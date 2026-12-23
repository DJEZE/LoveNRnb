'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { siteOrigin } from '@/lib/tickets/config'
import { normalizeEmail } from './access'
import { figuresFor, loadEventSummaries, loadVenueEvents, venueProfile } from './metrics'
import { computeSettlement, DJEZE_AND_FRIENDS_TERMS, EXTERNAL_KINDS, isSettlementStatus, parseTerms, type ExternalKind } from './revenue'
import {
  addExternal, addPartnerUser, createSettlement, loadAgreements, loadExternal, loadSettlements, resetPartnerUserLogin,
  saveAgreement, saveEventTerms, saveProfile, setPartnerUserActive, updateExternal, updateSettlement,
} from './store'

/** Every action checks the admin session itself. Venue partners (Clerk users) can never reach these. */
async function requireAdmin(): Promise<string> {
  const admin = await verifySession((await cookies()).get(SESSION_COOKIE)?.value ?? '')
  if (!admin) throw new Error('Not signed in as admin')
  return admin.email
}

function str(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim()
}
function cents(form: FormData, key: string): number {
  const n = Number(str(form, key).replace(/[$,]/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}
function bps(form: FormData, key: string): number {
  const n = Number(str(form, key).replace('%', ''))
  return Number.isFinite(n) ? Math.min(10_000, Math.max(0, Math.round(n * 100))) : 0
}

async function eventAtVenue(eventId: string, venueId: string) {
  const event = await getPrisma().event.findUnique({ where: { id: eventId }, select: { id: true, venueId: true } })
  if (!event || event.venueId !== venueId) throw new Error('That event is not at this venue')
  return event
}

const page = (venueId: string) => `/admin/venue-partners/${venueId}`

export async function saveProfileAction(form: FormData) {
  await requireAdmin()
  const venueId = str(form, 'venueId')
  const venue = await getPrisma().venue.findUnique({ where: { id: venueId }, select: { name: true } })
  if (!venue) throw new Error('Venue not found')
  const capacity = Number(str(form, 'capacity'))
  await saveProfile({
    venueId,
    displayName: str(form, 'displayName') || venue.name,
    logoUrl: str(form, 'logoUrl') || null,
    capacity: Number.isFinite(capacity) && capacity > 0 ? Math.round(capacity) : null,
    agePolicy: str(form, 'agePolicy') || null,
    active: form.get('active') != null,
  })
  revalidatePath('/admin/venue-partners')
  revalidatePath(page(venueId))
}

export async function inviteUserAction(form: FormData) {
  const actor = await requireAdmin()
  const venueId = str(form, 'venueId')
  const email = normalizeEmail(str(form, 'email'))
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email')
  await addPartnerUser({ venueId, email, name: str(form, 'name') || null, invitedBy: actor })
  try {
    const { clerkClient } = await import('@clerk/nextjs/server')
    const client = await clerkClient()
    await client.invitations.createInvitation({ emailAddress: email, redirectUrl: `${siteOrigin()}/sign-up`, notify: true, ignoreExisting: true })
  } catch (error) {
    // Already has an account (or Clerk refused): they just sign in with that email at /partner.
    console.warn(JSON.stringify({ level: 'warn', msg: 'partner_invite_email_skipped', error: error instanceof Error ? error.message.slice(0, 160) : 'unknown' }))
  }
  revalidatePath(page(venueId))
}

export async function setUserActiveAction(form: FormData) {
  await requireAdmin()
  const venueId = str(form, 'venueId')
  await setPartnerUserActive(str(form, 'userId'), venueId, str(form, 'active') === '1')
  revalidatePath(page(venueId))
}

export async function resetLoginAction(form: FormData) {
  await requireAdmin()
  const venueId = str(form, 'venueId')
  await resetPartnerUserLogin(str(form, 'userId'), venueId)
  revalidatePath(page(venueId))
}

/** Bar tiers as lines "5000 = 5" (sales threshold in dollars = commission %). */
function parseTiers(text: string) {
  return text.split(/\n|;/).map((line) => line.split('=').map((x) => x.trim().replace(/[$,%]/g, ''))).filter((p) => p.length === 2 && p[0] && p[1])
    .map(([t, r]) => ({ thresholdCents: Math.round(Number(t) * 100), bps: Math.round(Number(r) * 100) }))
}
/** Expenses as lines "DJ budget = 500 = organizer" (label = dollars = who paid it up front). */
function parseExpenses(text: string) {
  return text.split('\n').map((line) => line.split('=').map((x) => x.trim())).filter((p) => p.length >= 2 && p[0])
    .map(([label, amount, paidBy]) => ({ label, cents: Math.round(Number(amount.replace(/[$,]/g, '')) * 100), paidBy: paidBy === 'venue' ? 'venue' : 'organizer' }))
}

export async function saveAgreementAction(form: FormData) {
  const actor = await requireAdmin()
  const venueId = str(form, 'venueId')
  const name = str(form, 'name')
  if (!name) throw new Error('Name the agreement')
  const terms = parseTerms({
    onlineVenueBps: bps(form, 'onlinePct'),
    doorVenueBps: bps(form, 'doorPct'),
    barMethod: str(form, 'barMethod'),
    barTiers: parseTiers(str(form, 'barTiers')),
    rentalFeeCents: cents(form, 'rental'),
    guaranteeCents: cents(form, 'guarantee'),
    venueExpenses: parseExpenses(str(form, 'expenses')),
    processingFees: str(form, 'processingFees'),
    notes: str(form, 'notes'),
  })
  await saveAgreement({ venueId, familyId: str(form, 'familyId') || null, name, terms, actor })
  revalidatePath(page(venueId))
}

export async function addDjezePresetAction(form: FormData) {
  const actor = await requireAdmin()
  const venueId = str(form, 'venueId')
  await saveAgreement({ venueId, name: 'DJEZE & FRIENDS', terms: DJEZE_AND_FRIENDS_TERMS, actor })
  revalidatePath(page(venueId))
}

export async function saveEventTermsAction(form: FormData) {
  const actor = await requireAdmin()
  const venueId = str(form, 'venueId')
  const eventId = str(form, 'eventId')
  await eventAtVenue(eventId, venueId)
  const family = str(form, 'agreementFamily') || null
  if (family && !(await loadAgreements(venueId)).some((a) => a.familyId === family)) throw new Error('Agreement not found for this venue')
  await saveEventTerms({ eventId, agreementFamily: family, series: str(form, 'series') || null, actor })
  revalidatePath(page(venueId))
}

export async function addExternalAction(form: FormData) {
  const actor = await requireAdmin()
  const venueId = str(form, 'venueId')
  const eventId = str(form, 'eventId')
  await eventAtVenue(eventId, venueId)
  const kind = str(form, 'kind') as ExternalKind
  if (!(EXTERNAL_KINDS as readonly string[]).includes(kind)) throw new Error('Pick a type')
  const amount = cents(form, 'amount')
  if (kind !== 'adjustment' && amount < 0) throw new Error('Only adjustments can be negative')
  await addExternal({ eventId, kind, amountCents: amount, collectedBy: str(form, 'collectedBy') === 'organizer' ? 'organizer' : 'venue', label: str(form, 'label') || null, actor })
  revalidatePath(page(venueId))
}

export async function updateExternalAction(form: FormData) {
  await requireAdmin()
  const venueId = str(form, 'venueId')
  const eventId = str(form, 'eventId')
  await eventAtVenue(eventId, venueId)
  const op = str(form, 'op')
  await updateExternal(str(form, 'entryId'), eventId, op === 'void' ? { void: true } : { status: op === 'reconcile' ? 'reconciled' : 'reported' })
  revalidatePath(page(venueId))
}

/** Freezes the current figures and agreement version into a settlement. Moves no money. */
export async function createSettlementAction(form: FormData) {
  const actor = await requireAdmin()
  const venueId = str(form, 'venueId')
  const eventId = str(form, 'eventId')
  await eventAtVenue(eventId, venueId)
  const venue = await venueProfile(venueId)
  const event = (await loadVenueEvents(venueId)).find((e) => e.id === eventId)
  if (!venue || !event) throw new Error('Event not found')
  const agreement = event.agreementFamily ? (await loadAgreements(venueId)).find((a) => a.familyId === event.agreementFamily) ?? null : null
  if (!agreement) throw new Error('Attach an agreement to this event first')
  const summary = (await loadEventSummaries([event], venue.capacity)).get(eventId)!
  const figures = figuresFor(summary, await loadExternal([eventId]))
  const result = computeSettlement(agreement.terms, figures)
  await createSettlement({
    eventId, venueId, agreementId: agreement.id, result, actor,
    snapshot: { agreementName: agreement.name, agreementVersion: agreement.version, terms: agreement.terms, figures, result, createdAt: new Date().toISOString() },
  })
  revalidatePath(page(venueId))
}

export async function updateSettlementAction(form: FormData) {
  const actor = await requireAdmin()
  const venueId = str(form, 'venueId')
  const id = str(form, 'settlementId')
  const status = str(form, 'status')
  if (!isSettlementStatus(status)) throw new Error('Pick a status')
  const existing = (await loadSettlements([venueId])).find((s) => s.id === id)
  if (!existing) throw new Error('Settlement not found')
  const date = str(form, 'settlementDate')
  await updateSettlement(id, venueId, actor, {
    status,
    paidCents: Math.max(0, cents(form, 'paid')),
    settlementDate: date ? new Date(`${date}T12:00:00Z`) : null,
    paymentReference: str(form, 'reference') || null,
  })
  revalidatePath(page(venueId))
}
