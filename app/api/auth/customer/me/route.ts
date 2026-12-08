import { NextRequest, NextResponse } from 'next/server'
import { auth, clerkClient, currentUser } from '@clerk/nextjs/server'
import { parseBuyerGender } from '@/lib/tickets/buyer'
import { profileFromClerkUser } from '@/lib/accounts/clerk-event'
import { readClerkProfile } from '@/lib/accounts/session'
import { setMarketingPreferences, setShowOnGuestlist, upsertClerkUser } from '@/lib/accounts/sync'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'

type PrivateMeta = {
  gender?: string
  birthday?: string
  instagram?: string
  tiktok?: string
}

export async function GET() {
  try {
    const { userId } = await auth()
    if (!userId) return NextResponse.json({ customer: null })
    const user = await currentUser()
    if (!user) return NextResponse.json({ customer: null })
    const profile = profileFromClerkUser(user)
    const meta = (user.privateMetadata ?? {}) as PrivateMeta
    const gender = parseBuyerGender(meta.gender)
    const account = await accountFlags(profile.clerkUserId)
    const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ')
    return NextResponse.json({
      customer: {
        name,
        email: profile.primaryEmail ?? '',
        phone: profile.phone,
        gender: gender && gender !== 'invalid' ? gender : null,
        birthday: meta.birthday ?? null,
        instagram: meta.instagram ?? null,
        tiktok: meta.tiktok ?? null,
        marketingEmail: account.marketingEmail,
        marketingSms: account.marketingSms,
        marketingKnown: account.marketingKnown,
        hasSavedCustomer: account.hasSavedCustomer,
        showOnGuestlist: account.showOnGuestlist,
        imageUrl: account.imageUrl,
      },
    })
  } catch {
    return NextResponse.json({ customer: null })
  }
}

export async function PATCH(req: NextRequest) {
  const profile = await readClerkProfile()
  if (!profile) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const body = await req.json().catch(() => ({})) as {
    gender?: string
    birthday?: string | null
    instagram?: string | null
    tiktok?: string | null
    marketingEmail?: boolean
    marketingSms?: boolean
    showOnGuestlist?: boolean
  }

  const update: PrivateMeta = {}

  if (body.gender !== undefined) {
    const gender = parseBuyerGender(body.gender)
    if (!gender || gender === 'invalid') {
      return NextResponse.json({ error: 'Invalid gender' }, { status: 400 })
    }
    update.gender = gender
  }

  if (body.birthday !== undefined) {
    if (body.birthday && !/^\d{4}-\d{2}-\d{2}$/.test(body.birthday)) {
      return NextResponse.json({ error: 'Invalid birthday' }, { status: 400 })
    }
    update.birthday = body.birthday ?? undefined
  }

  if (body.instagram !== undefined) {
    update.instagram = body.instagram?.replace(/^@/, '').trim() || undefined
  }

  if (body.tiktok !== undefined) {
    update.tiktok = body.tiktok?.replace(/^@/, '').trim() || undefined
  }

  if (Object.keys(update).length > 0) {
    const client = await clerkClient()
    await client.users.updateUserMetadata(profile.clerkUserId, {
      privateMetadata: update,
    })
    // Mirror profile fields to DB so admin can query them
    const dbUpdate: { birthday?: Date | null; instagram?: string | null; tiktok?: string | null } = {}
    if (update.birthday !== undefined) dbUpdate.birthday = update.birthday ? new Date(update.birthday) : null
    if (update.instagram !== undefined) dbUpdate.instagram = update.instagram || null
    if (update.tiktok !== undefined) dbUpdate.tiktok = update.tiktok || null
    if (Object.keys(dbUpdate).length > 0) {
      await getPrisma().customer.updateMany({
        where: { clerkUserId: profile.clerkUserId },
        data: dbUpdate,
      })
    }
  }

  const marketing: { marketingEmail?: boolean; marketingSms?: boolean } = {}
  if (typeof body.marketingEmail === 'boolean') marketing.marketingEmail = body.marketingEmail
  if (typeof body.marketingSms === 'boolean') marketing.marketingSms = body.marketingSms
  if (marketing.marketingEmail !== undefined || marketing.marketingSms !== undefined) {
    try {
      const customerId = await upsertClerkUser(profile)
      await setMarketingPreferences(customerId, marketing)
    } catch (error) {
      console.error(JSON.stringify({
        level: 'error',
        msg: 'marketing_opt_in_failed',
        error: error instanceof Error ? error.message : 'marketing opt-in failed',
      }))
      return NextResponse.json({ error: 'Could not save marketing preferences.' }, { status: 503 })
    }
  }

  if ('showOnGuestlist' in body) {
    if (typeof body.showOnGuestlist !== 'boolean') {
      return NextResponse.json({ error: 'showOnGuestlist must be true or false.' }, { status: 400 })
    }
    try {
      const customerId = await upsertClerkUser(profile)
      await setShowOnGuestlist(customerId, body.showOnGuestlist)
    } catch (error) {
      console.error(JSON.stringify({
        level: 'error',
        msg: 'guestlist_opt_out_failed',
        error: error instanceof Error ? error.message : 'guestlist preference failed',
      }))
      return NextResponse.json({ error: 'Could not save guestlist preference.' }, { status: 503 })
    }
  }

  return NextResponse.json({ ok: true })
}

async function accountFlags(clerkUserId: string): Promise<{
  marketingEmail: boolean
  marketingSms: boolean
  marketingKnown: boolean
  hasSavedCustomer: boolean
  showOnGuestlist: boolean
  imageUrl: string | null
}> {
  try {
    const account = await getPrisma().customer.findUnique({
      where: { clerkUserId },
      select: {
        marketingEmail: true,
        marketingSms: true,
        stripeCustomerId: true,
        deletedAt: true,
        showOnGuestlist: true,
        imageUrl: true,
      },
    })
    if (account?.deletedAt) {
      return { marketingEmail: false, marketingSms: false, marketingKnown: true, hasSavedCustomer: false, showOnGuestlist: false, imageUrl: null }
    }
    // Account creation opts both channels in. Show that until a row exists so a profile save does not opt them out.
    if (!account) return { marketingEmail: true, marketingSms: true, marketingKnown: true, hasSavedCustomer: false, showOnGuestlist: true, imageUrl: null }
    return {
      marketingEmail: account.marketingEmail,
      marketingSms: account.marketingSms,
      marketingKnown: true,
      hasSavedCustomer: Boolean(account.stripeCustomerId),
      showOnGuestlist: account.showOnGuestlist,
      imageUrl: account.imageUrl,
    }
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'customer_account_unavailable',
      error: error instanceof Error ? error.message : 'account lookup failed',
    }))
    return { marketingEmail: true, marketingSms: true, marketingKnown: false, hasSavedCustomer: false, showOnGuestlist: true, imageUrl: null }
  }
}
