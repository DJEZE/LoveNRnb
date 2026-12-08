import crypto from 'node:crypto'
import type { ClerkProfile } from './clerk-event'
import { discardStoredPhoto } from './profile-photo'
import { syncBrevoContact } from './brevo-contact'
import { syncBuyerToLaylo } from '@/lib/tickets/laylo'
import { getPrisma, isUniqueConflict } from '@/lib/tickets/db'
import { bustGuestlistCache, guestlistSlugsForCustomer } from '@/lib/tickets/guestlist'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function referralCode(bytes: (size: number) => Buffer = (size) => crypto.randomBytes(size)): string {
  const raw = bytes(8)
  return Array.from(raw, (value) => ALPHABET[value % ALPHABET.length]).join('')
}

export function deliverableEmail(email: string | null | undefined): email is string {
  if (!email) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.endsWith('@accounts.invalid')
}

export async function applyClerkDelivery(input: {
  deliveryId: string
  type: 'user.created' | 'user.updated' | 'user.deleted'
  profile: ClerkProfile
}): Promise<{ duplicate: boolean }> {
  const state = await claimDelivery(input.deliveryId, input.type)
  if (state === 'done') return { duplicate: true }
  if (input.type === 'user.deleted') await anonymizeClerkUser(input.profile.clerkUserId)
  else await upsertClerkUser(input.profile)
  await getPrisma().webhookEvent.update({
    where: { eventId: input.deliveryId },
    data: { processedAt: new Date(), error: null },
  })
  return { duplicate: false }
}

export async function upsertClerkUser(profile: ClerkProfile): Promise<string> {
  const prisma = getPrisma()
  let email = normalizeEmail(profile.primaryEmail) ?? placeholderEmail(profile.clerkUserId)
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const existing = await prisma.customer.findUnique({ where: { clerkUserId: profile.clerkUserId } })
    if (existing?.deletedAt) return existing.id
    if (existing) {
      await updateLiveAccount(existing.id, profile, email)
      return existing.id
    }
    try {
      const created = await prisma.customer.create({
        data: {
          clerkUserId: profile.clerkUserId,
          email,
          name: displayName(profile),
          phone: cleanPhone(profile.phone),
          emailVerified: verified(profile, email),
          marketingEmail: true,
          marketingSms: true,
          marketingConsentAt: new Date(),
          referralCode: referralCode(),
          ...imageWrite(profile, null),
        },
      })
      if (verified(profile, email)) await linkVerifiedOrders(created.id, profile.clerkUserId, email)
      if (deliverableEmail(email)) {
        void syncBrevoContact({
          email,
          firstName: displayName(profile),
          lastName: '',
          phone: cleanPhone(profile.phone),
          marketingOptIn: true,
        }, brevoEnv())
      }
      void syncBuyerToLaylo({
        email,
        name: displayName(profile),
        phone: cleanPhone(profile.phone),
        firstName: profile.firstName || undefined,
        lastName: profile.lastName || undefined,
      })
      return created.id
    } catch (error) {
      if (!isUniqueConflict(error)) throw error
      const fields = uniqueFields(error)
      if (fields.some((field) => field.includes('email'))) {
        const other = await prisma.customer.findUnique({ where: { email } })
        if (other && !other.clerkUserId && !other.deletedAt && verified(profile, email)) {
          await prisma.customer.update({
            where: { id: other.id },
            data: {
              clerkUserId: profile.clerkUserId,
              name: displayName(profile),
              phone: cleanPhone(profile.phone),
              emailVerified: true,
              referralCode: other.referralCode ?? referralCode(),
            },
          })
          await fillClerkImage(other.id, profile)
          await linkVerifiedOrders(other.id, profile.clerkUserId, email)
          return other.id
        }
        email = placeholderEmail(profile.clerkUserId)
        continue
      }
    }
  }
  const saved = await prisma.customer.findUnique({ where: { clerkUserId: profile.clerkUserId } })
  if (saved) return saved.id
  throw new Error(`Could not save Clerk user ${profile.clerkUserId}`)
}

export async function anonymizeClerkUser(clerkUserId: string): Promise<void> {
  const prisma = getPrisma()
  const existing = await prisma.customer.findUnique({ where: { clerkUserId } })
  if (existing?.deletedAt) return
  if (existing && deliverableEmail(existing.email)) {
    await syncBrevoContact({
      email: existing.email,
      firstName: existing.name,
      lastName: '',
      phone: existing.phone,
      marketingOptIn: false,
    }, brevoEnv())
  }
  if (!existing) {
    await prisma.customer.create({
      data: {
        clerkUserId,
        email: `deleted+${clerkUserId}@accounts.invalid`,
        name: 'Deleted',
        emailVerified: false,
        marketingEmail: false,
        marketingSms: false,
        deletedAt: new Date(),
        referralCode: referralCode(),
      },
    })
    return
  }
  await prisma.customer.update({
    where: { id: existing.id },
    data: {
      email: `deleted+${existing.id}@accounts.invalid`,
      name: 'Deleted',
      phone: null,
      emailVerified: false,
      marketingEmail: false,
      marketingSms: false,
      marketingConsentAt: null,
      showOnGuestlist: false,
      imageUrl: null,
      deletedAt: new Date(),
    },
  })
  try {
    const slugs = await guestlistSlugsForCustomer(existing.id, existing.clerkUserId)
    bustGuestlistCache(slugs)
    await discardStoredPhoto(existing.imageUrl)
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'profile_photo_cleanup_failed',
      error: error instanceof Error ? error.message : 'photo cleanup failed',
    }))
  }
}

export async function setMarketingPreferences(
  customerId: string,
  prefs: { marketingEmail?: boolean; marketingSms?: boolean },
): Promise<void> {
  const data: {
    marketingEmail?: boolean
    marketingSms?: boolean
    marketingConsentAt?: Date | null
  } = {}
  if (typeof prefs.marketingEmail === 'boolean') {
    data.marketingEmail = prefs.marketingEmail
    data.marketingConsentAt = prefs.marketingEmail ? new Date() : null
  }
  if (typeof prefs.marketingSms === 'boolean') data.marketingSms = prefs.marketingSms
  if (Object.keys(data).length === 0) return
  const customer = await getPrisma().customer.update({
    where: { id: customerId },
    data,
  })
  if (!deliverableEmail(customer.email)) return
  await syncBrevoContact({
    email: customer.email,
    firstName: customer.name,
    lastName: '',
    phone: customer.phone,
    marketingOptIn: customer.marketingEmail,
  }, brevoEnv())
}

export async function setShowOnGuestlist(customerId: string, show: boolean): Promise<void> {
  await getPrisma().customer.update({
    where: { id: customerId },
    data: { showOnGuestlist: show },
  })
}

export async function setMarketingOptIn(customerId: string, optIn: boolean): Promise<void> {
  await setMarketingPreferences(customerId, { marketingEmail: optIn })
}

export async function viewerForClerkUser(clerkUserId: string): Promise<
  { clerkUserId: string; customerId: string | null; deleted: boolean }
> {
  try {
    const account = await getPrisma().customer.findUnique({
      where: { clerkUserId },
      select: { id: true, deletedAt: true },
    })
    if (!account) return { clerkUserId, customerId: null, deleted: false }
    return { clerkUserId, customerId: account.id, deleted: account.deletedAt !== null }
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'customer_account_unavailable',
      error: error instanceof Error ? error.message : 'account lookup failed',
    }))
    return { clerkUserId, customerId: null, deleted: false }
  }
}

export async function linkVerifiedOrders(customerId: string, clerkUserId: string, email: string): Promise<number> {
  if (!deliverableEmail(email)) return 0
  const prisma = getPrisma()
  const orders = await prisma.order.findMany({
    where: {
      email: { equals: email, mode: 'insensitive' },
      clerkUserId: null,
      OR: [{ customerId: null }, { customerId }],
    },
    select: { id: true },
  })
  if (orders.length === 0) return 0
  await prisma.order.updateMany({
    where: { id: { in: orders.map((order) => order.id) } },
    data: { clerkUserId, customerId },
  })
  return orders.length
}

async function updateLiveAccount(customerId: string, profile: ClerkProfile, email: string): Promise<void> {
  const prisma = getPrisma()
  const current = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } })
  const nextEmail = email === current.email || !(await emailTaken(email, customerId)) ? email : current.email
  const updated = await prisma.customer.update({
    where: { id: customerId },
    data: {
      email: nextEmail,
      name: displayName(profile),
      phone: cleanPhone(profile.phone),
      emailVerified: verified(profile, nextEmail),
      referralCode: current.referralCode ?? referralCode(),
    },
  })
  await fillClerkImage(customerId, profile)
  if (verified(profile, nextEmail)) await linkVerifiedOrders(customerId, profile.clerkUserId, nextEmail)
  if (updated.marketingEmail && deliverableEmail(updated.email)) {
    await syncBrevoContact({
      email: updated.email,
      firstName: updated.name,
      lastName: '',
      phone: updated.phone,
      marketingOptIn: true,
    }, brevoEnv())
  }
}

async function emailTaken(email: string, customerId: string): Promise<boolean> {
  const other = await getPrisma().customer.findUnique({ where: { email } })
  return Boolean(other && other.id !== customerId)
}

async function claimDelivery(deliveryId: string, eventType: string): Promise<'done' | 'work'> {
  const prisma = getPrisma()
  const id = crypto.randomUUID()
  const inserted = await prisma.$queryRaw<{ id: string }[]>`
    INSERT INTO webhook_events (id, provider, event_id, event_type, created_at)
    VALUES (${id}, 'clerk', ${deliveryId}, ${eventType}, NOW())
    ON CONFLICT (event_id) DO NOTHING
    RETURNING id
  `
  if (inserted.length > 0) return 'work'
  const row = await prisma.webhookEvent.findUnique({ where: { eventId: deliveryId } })
  if (!row) throw new Error(`Webhook event ${deliveryId} disappeared after a unique conflict`)
  if (row.processedAt) return 'done'
  return 'work'
}

function brevoEnv(): { apiKey?: string; listId?: string } {
  return {
    apiKey: process.env.BREVO_API_KEY,
    listId: process.env.BREVO_LIST_ID,
  }
}

function verified(profile: ClerkProfile, email: string): boolean {
  return profile.primaryEmailVerified && normalizeEmail(profile.primaryEmail) === email
}

function normalizeEmail(email: string | null): string | null {
  const value = email?.trim().toLowerCase() ?? ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null
  return value
}

function placeholderEmail(clerkUserId: string): string {
  return `clerk+${clerkUserId}@accounts.invalid`
}

function displayName(profile: ClerkProfile): string {
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim()
  return name || 'Guest'
}

function cleanPhone(phone: string | null): string | null {
  const value = phone?.trim() ?? ''
  if (!value) return null
  return value.slice(0, 40)
}

/**
 * Clerk may fill a photo only when the account has none.
 * A stored photo, including one the fan uploaded, is left alone.
 */
function imageWrite(profile: ClerkProfile, currentImageUrl: string | null): { imageUrl: string } | Record<string, never> {
  if (!profile.imageUrl) return {}
  if (currentImageUrl) return {}
  return { imageUrl: profile.imageUrl }
}

async function fillClerkImage(customerId: string, profile: ClerkProfile): Promise<void> {
  if (!profile.imageUrl) return
  const current = await getPrisma().customer.findUnique({
    where: { id: customerId },
    select: { imageUrl: true },
  })
  const data = imageWrite(profile, current?.imageUrl ?? null)
  if (!('imageUrl' in data)) return
  await getPrisma().customer.updateMany({
    where: { id: customerId, imageUrl: null },
    data,
  })
}

function uniqueFields(error: unknown): string[] {
  if (!isUniqueConflict(error)) return []
  const target = (error as { meta?: { target?: string | string[] } }).meta?.target
  if (Array.isArray(target)) return target
  if (typeof target === 'string') return [target]
  return []
}
