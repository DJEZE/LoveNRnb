import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { clerkUserMetadata } from '@/lib/accounts/clerk-id'
import { metaMatchMetadata } from '@/lib/meta/events'
import type { Utm } from '@/lib/attribution/utm'
import { checkoutBuyerMetadata, parsePublicCheckout, splitPersonName } from '@/lib/tickets/buyer'
import { getPrisma, type Tx } from '@/lib/tickets/db'
import { brevoSender, type EmailSender } from '@/lib/tickets/email'
import { createEmbeddedPayment } from '@/lib/tickets/embedded-payment'
import { completeFreePromoOrder } from '@/lib/tickets/free-order'
import { fulfillFreeHolds } from '@/lib/tickets/fulfill'
import { heldAdmissions, lockTicketType, releaseExpiredEmbeddedHolds, returnAdmissions } from '@/lib/tickets/inventory'
import { priceLines } from '@/lib/tickets/order-pricing'
import { stripePayments, type TicketPayments } from '@/lib/tickets/payments'
import { LADIES_KEY, OCCASIONS } from './config'
import { confirmOrder, reconcileSession } from './confirm'
import { admissionStates, audit, loadExperience, openDates, sectionStates, sessionByDate, type Session } from './store'

/** Minutes a section stays reserved for someone at the payment step. */
export const HOLD_MINUTES = 15

export type BookingRequest = {
  key: string
  date: string
  kind: 'ladies_rsvp' | 'admission' | 'section' | 'celebration'
  admissionKey?: string | null
  section?: string | null
  quantity?: number
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  phone?: string | null
  gender?: string | null
  partySize?: number
  occasion?: string | null
  notes?: string | null
  emailConsent?: boolean
  smsConsent?: boolean
  terms?: boolean
  bottleTerms?: boolean
  promoterCode?: string | null
}
export type BookingContext = {
  rateSubject: string
  clerkUserId?: string | null
  utm?: Utm
  attribution?: { fbp?: string | null; fbc?: string | null; clientIp?: string | null; clientUserAgent?: string | null }
}
type Deps = { payments?: TicketPayments; sender?: EmailSender; now?: Date }
export type BookingResult =
  | { ok: true; state: 'confirmed'; paymentIntentId: string }
  | { ok: true; state: 'requested' }
  | { ok: true; state: 'pay'; clientSecret: string; paymentIntentId: string; amountCents: number }
  | { ok: false; status: number; error: string }

const fail = (status: number, error: string): BookingResult => ({ ok: false, status, error })
const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) || null : null)

async function promoterFor(code: string | null | undefined): Promise<string | null> {
  const clean = typeof code === 'string' ? code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) : ''
  if (!clean) return null
  const rows = await getPrisma().$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT p.id FROM promoters p JOIN experience_members m ON m.promoter_id = p.id AND m.role = 'promoter' AND m.active WHERE p.code = ${clean} AND p.active LIMIT 1`)
  return rows[0]?.id ?? null
}

/** The one way in for every public booking. Prices, inventory, cutoffs and promoter come from the server only. */
export async function book(input: BookingRequest, ctx: BookingContext, deps: Deps = {}): Promise<BookingResult> {
  const now = deps.now ?? new Date()
  if (!/^[A-Za-z0-9-]{16,80}$/.test(input.key ?? '')) return fail(400, 'Reload the page and try again.')
  const exp = await loadExperience()
  const session = exp?.status === 'live' && openDates(exp, now).includes(input.date) ? await sessionByDate(input.date) : null
  if (!session || session.status === 'canceled') return fail(404, 'That Friday is not available.')
  if (session.status !== 'open') return fail(409, 'Bookings are closed for that Friday.')
  if (input.terms !== true) return fail(400, 'Agree to the terms to continue.')
  // The shared checkout needs an answer here; "prefer not to say" is one.
  const buyer = parsePublicCheckout({ ...input, gender: input.gender || 'PREFER_NOT_TO_SAY' })
  if (!buyer.ok) return fail(400, buyer.error)
  const b = buyer.buyer

  await reconcileSession(session.id, now)
  let ticketTypeId: string
  let quantity = 1
  let guests = 1
  const isSection = input.kind === 'section' || input.kind === 'celebration'
  if (isSection) {
    const section = (await sectionStates(session.id, now)).find((s) => s.code === input.section)
    if (!section || section.status === 'blocked') return fail(404, 'Pick a section.')
    if (input.bottleTerms !== true) return fail(400, `Confirm that bottles are not included and the ${section.bottles} bottle minimum applies.`)
    guests = Number.isInteger(input.partySize) ? input.partySize! : 0
    if (guests < 1 || guests > section.guests) return fail(400, `Section ${section.code} allows up to ${section.guests} guests.`)
    ticketTypeId = section.ticketTypeId
  } else {
    const tickets = await admissionStates(session.id, now)
    const key = input.kind === 'ladies_rsvp' ? LADIES_KEY : input.admissionKey
    const template = session.settings.admissions.find((a) => a.key === key && a.audience === 'public')
    const ticket = tickets.find((t) => t.key === key)
    if (!template || !ticket || (input.kind === 'admission') !== (ticket.priceCents > 0)) return fail(404, 'That ticket is not on sale.')
    if (!ticket.active) return fail(409, input.kind === 'ladies_rsvp' ? 'Free RSVPs have closed for this Friday. Paid admission is still available when listed.' : 'That ticket is no longer on sale.')
    quantity = input.kind === 'admission' && Number.isInteger(input.quantity) ? Math.min(8, Math.max(1, input.quantity!)) : 1
    guests = quantity
    ticketTypeId = ticket.ticketTypeId
  }
  const occasion = clip(input.occasion, 60)
  const cel = session.settings.celebration
  if (input.kind === 'celebration') {
    if (!cel.enabled) return fail(409, 'Celebration sections are not offered this Friday.')
    if (!cel.sections.includes(input.section!)) return fail(409, 'That section can only be booked with a reservation fee.')
    if (!occasion || !(OCCASIONS as readonly string[]).includes(occasion)) return fail(400, 'Pick what you are celebrating.')
    if (guests < cel.minParty) return fail(400, `Celebration sections need a party of at least ${cel.minParty}.`)
  }

  const prior = await getPrisma().$queryRaw<{ session_id: string; section_code: string | null; kind: string; email: string; order_id: string | null; status: string }[]>(Prisma.sql`SELECT * FROM experience_bookings WHERE booking_key = ${input.key}`)
  if (prior[0]) {
    const p = prior[0]
    if (p.session_id !== session.id || p.kind !== input.kind || p.section_code !== (isSection ? input.section! : null) || p.email !== b.email) return fail(409, 'This booking changed. Reload the page and try again.')
    if (p.status === 'pending_approval') return { ok: true, state: 'requested' }
    if (p.status !== 'pending_payment' && p.status !== 'confirmed') return fail(409, 'This booking expired. Try again.')
  }
  const promoterId = await promoterFor(input.promoterCode)
  const id = crypto.randomUUID()
  // Details and promoter are fixed before payment. After that only the audited admin tool can change the promoter.
  await getPrisma().$executeRaw(Prisma.sql`
    INSERT INTO experience_bookings (id, booking_key, session_id, kind, status, section_code, name, email, phone, party_size, quantity, occasion, notes, email_consent, sms_consent, terms_at, promoter_id)
    VALUES (${id}, ${input.key}, ${session.id}, ${input.kind}, 'pending_payment', ${isSection ? input.section! : null}, ${b.name}, ${b.email}, ${b.phone}, ${guests}, ${quantity}, ${occasion}, ${clip(input.notes, 1000)},
      ${input.emailConsent === true}, ${input.smsConsent === true}, ${now}, ${promoterId})
    ON CONFLICT (booking_key) DO UPDATE SET name = EXCLUDED.name, phone = EXCLUDED.phone, party_size = EXCLUDED.party_size, occasion = EXCLUDED.occasion, notes = EXCLUDED.notes,
      email_consent = EXCLUDED.email_consent, sms_consent = EXCLUDED.sms_consent, updated_at = now()
    WHERE experience_bookings.order_id IS NULL AND experience_bookings.status = 'pending_payment'`)

  if (input.kind === 'celebration') return celebrate(session, input.key, ticketTypeId, now, deps)

  const draft = {
    items: [{ ticketTypeId, quantity }], firstName: b.firstName, lastName: b.lastName, email: b.email, phone: b.phone, gender: b.gender,
    idempotencyKey: input.key, rateSubject: ctx.rateSubject, clerkUserId: ctx.clerkUserId ?? null, attribution: ctx.attribution,
  }
  if (input.kind === 'ladies_rsvp') {
    const r = await completeFreePromoOrder(draft, deps)
    if (!r.ok) { await dropBooking(input.key); return fail(r.status, r.error) }
    await confirmOrder(r.orderId, input.key)
    return { ok: true, state: 'confirmed', paymentIntentId: r.paymentIntentId }
  }
  const pay = await createEmbeddedPayment({ ...draft, utm: ctx.utm }, deps)
  if (!pay.ok) {
    await dropBooking(input.key)
    return fail(pay.status, /sold out/i.test(pay.error) && isSection ? `Section ${input.section} was just taken. Pick another section.` : pay.error)
  }
  const until = new Date(now.getTime() + HOLD_MINUTES * 60_000)
  await getPrisma().inventoryHold.updateMany({ where: { idempotencyKey: `${input.key}_0`, status: 'active', graceUntil: { gt: until } }, data: { expiresAt: until, graceUntil: until } })
  return { ok: true, state: 'pay', clientSecret: pay.clientSecret, paymentIntentId: pay.paymentIntentId, amountCents: pay.amountCents }
}

/** A failed start leaves nothing behind (unless it already became an order). */
async function dropBooking(key: string): Promise<void> {
  const held = await getPrisma().inventoryHold.findFirst({ where: { idempotencyKey: `${key}_0`, status: 'active' }, select: { id: true } })
  if (!held) await getPrisma().$executeRaw(Prisma.sql`UPDATE experience_bookings SET status = 'expired', updated_at = now() WHERE booking_key = ${key} AND status = 'pending_payment' AND order_id IS NULL`)
}

/** Takes one unit of a ticket type at $0 inside the caller's transaction, with the same lock and count as a sale. */
async function freeHold(tx: Tx, ticketTypeId: string, key: string, who: { name: string; email: string; phone: string | null }, now: Date): Promise<string | null> {
  await lockTicketType(tx, ticketTypeId)
  await releaseExpiredEmbeddedHolds(tx, ticketTypeId, now)
  const t = await tx.ticketType.findUniqueOrThrow({ where: { id: ticketTypeId } })
  if (!t.isActive || t.inventoryCap - t.soldCount - await heldAdmissions(tx, t.id) < 1) return null
  const far = new Date(now.getTime() + 365 * 86_400_000)
  const hold = await tx.inventoryHold.create({
    data: { ticketTypeId, quantity: 1, admits: 1, admissions: 1, unitPriceCents: 0, status: 'active', expiresAt: far, graceUntil: far, idempotencyKey: `${key}_0`, integrationSuffix: 'fiftyfri', buyerEmail: who.email, buyerName: who.name, buyerPhone: who.phone },
  })
  return hold.id
}

async function issueHold(holdId: string, session: Session, key: string, deps: Deps): Promise<BookingResult> {
  const hold = await getPrisma().inventoryHold.findUniqueOrThrow({ where: { id: holdId } })
  const person = splitPersonName(hold.buyerName)
  const r = await fulfillFreeHolds({
    holds: [hold], eventId: session.eventId, charge: priceLines([{ unitPriceCents: 0, quantity: 1, feeUnits: 1 }], null),
    metadata: checkoutBuyerMetadata({ name: hold.buyerName, ...person, phone: hold.buyerPhone, gender: null }),
  }, { payments: deps.payments ?? stripePayments(), sender: deps.sender ?? brevoSender })
  if (!r.ok) return fail(r.status, r.error)
  await confirmOrder(r.orderId, key)
  return { ok: true, state: 'confirmed', paymentIntentId: r.paymentIntentId }
}

async function celebrate(session: Session, key: string, ticketTypeId: string, now: Date, deps: Deps): Promise<BookingResult> {
  const { requireApproval, weeklyLimit } = session.settings.celebration
  const out = await getPrisma().$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`celebrate:${session.id}`}))`)
    const [row] = await tx.$queryRaw<{ name: string; email: string; phone: string | null; hold_id: string | null }[]>(Prisma.sql`SELECT name, email, phone, hold_id FROM experience_bookings WHERE booking_key = ${key} FOR UPDATE`)
    if (row.hold_id) return { holdId: row.hold_id }
    if (weeklyLimit !== null) {
      const [{ n }] = await tx.$queryRaw<{ n: bigint }[]>(Prisma.sql`SELECT COUNT(*) AS n FROM experience_bookings WHERE session_id = ${session.id} AND kind = 'celebration' AND status IN ('pending_approval','confirmed','checked_in')`)
      if (Number(n) >= weeklyLimit) return { error: 'All celebration sections are taken for this Friday. You can still reserve a section with the reservation fee.' }
    }
    const holdId = await freeHold(tx, ticketTypeId, key, row, now)
    if (!holdId) return { error: 'That section was just taken. Pick another section.' }
    await tx.$executeRaw(Prisma.sql`UPDATE experience_bookings SET hold_id = ${holdId}, status = ${requireApproval ? 'pending_approval' : 'pending_payment'}, updated_at = now() WHERE booking_key = ${key}`)
    return { holdId }
  }, { timeout: 20_000, maxWait: 10_000 })
  if (!('holdId' in out) || !out.holdId) { await dropBooking(key); return fail(409, out.error ?? 'Try again.') }
  return requireApproval ? { ok: true, state: 'requested' } : issueHold(out.holdId, session, key, deps)
}

type BookingRow = { id: string; booking_key: string; kind: string; status: string; hold_id: string | null; order_id: string | null; section_code: string | null }
const getBooking = async (id: string, session: Session): Promise<BookingRow | null> =>
  (await getPrisma().$queryRaw<BookingRow[]>(Prisma.sql`SELECT * FROM experience_bookings WHERE id = ${id} AND session_id = ${session.id}`))[0] ?? null

export async function decideCelebration(session: Session, bookingId: string, approve: boolean, actor: string, deps: Deps = {}): Promise<BookingResult> {
  const row = await getBooking(bookingId, session)
  if (!row || row.status !== 'pending_approval' || !row.hold_id) return fail(409, 'That request was already handled.')
  if (approve) {
    const r = await issueHold(row.hold_id, session, row.booking_key, deps)
    if (r.ok) await audit(actor, 'celebration_approved', bookingId, { section: row.section_code })
    return r
  }
  await getPrisma().$transaction(async (tx) => {
    await tx.inventoryHold.updateMany({ where: { id: row.hold_id!, status: 'active' }, data: { status: 'released' } })
    await tx.$executeRaw(Prisma.sql`UPDATE experience_bookings SET status = 'declined', updated_at = now() WHERE id = ${bookingId} AND status = 'pending_approval'`)
    await audit(actor, 'celebration_declined', bookingId, { section: row.section_code }, tx)
  })
  return { ok: true, state: 'requested' }
}

/** Staff-issued free entry: promoter guestlist names and complimentary admission. */
export async function issueStaffEntry(session: Session, input: { kind: 'guestlist' | 'comp'; name: string; email: string; phone: string | null; promoterId: string | null; actor: string }, deps: Deps = {}): Promise<BookingResult> {
  const now = deps.now ?? new Date()
  const name = clip(input.name, 120)
  const email = input.email.trim().toLowerCase()
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'Enter a name and a valid email. The ticket is sent there.')
  if (session.status === 'canceled') return fail(409, 'That Friday is canceled.')
  const ticket = (await admissionStates(session.id, now)).find((t) => t.key === input.kind)
  if (!ticket?.active) return fail(409, 'That list is closed for this Friday.')
  const key = crypto.randomUUID()
  const holdId = await getPrisma().$transaction(async (tx) => {
    await lockTicketType(tx, ticket.ticketTypeId)
    const dup = await tx.$queryRaw<unknown[]>(Prisma.sql`SELECT 1 FROM experience_bookings WHERE session_id = ${session.id} AND kind = ${input.kind} AND email = ${email} AND status IN ('confirmed','checked_in','pending_payment')`)
    if (dup.length) return 'dup'
    const id = await freeHold(tx, ticket.ticketTypeId, key, { name, email, phone: input.phone }, now)
    if (id) await tx.$executeRaw(Prisma.sql`INSERT INTO experience_bookings (id, booking_key, session_id, kind, status, hold_id, name, email, phone, promoter_id) VALUES (${crypto.randomUUID()}, ${key}, ${session.id}, ${input.kind}, 'pending_payment', ${id}, ${name}, ${email}, ${input.phone}, ${input.promoterId})`)
    return id
  })
  if (holdId === 'dup') return fail(409, 'That person is already on the list for this Friday.')
  if (!holdId) return fail(409, 'The list is full for this Friday.')
  await audit(input.actor, `${input.kind}_added`, session.date, { name, promoterId: input.promoterId })
  return issueHold(holdId, session, key, deps)
}

/** Frees a section (no-show, or canceled with the guest). Voids its QR. Never refunds: refunds are made in Stripe. */
export async function releaseSection(session: Session, bookingId: string, actor: string): Promise<BookingResult> {
  const row = await getBooking(bookingId, session)
  if (!row?.section_code || !row.order_id || row.status !== 'confirmed') return fail(409, 'Only a confirmed section that has not checked in can be released.')
  await getPrisma().$transaction(async (tx) => {
    const voided = await tx.ticket.updateMany({ where: { orderId: row.order_id!, status: 'issued' }, data: { status: 'void', voidedAt: new Date(), voidReason: 'section_released' } })
    if (voided.count === 0) throw new Error('This section just checked in.')
    const [s] = await tx.$queryRaw<{ ticket_type_id: string }[]>(Prisma.sql`SELECT ticket_type_id FROM session_sections WHERE session_id = ${session.id} AND code = ${row.section_code}`)
    await returnAdmissions(tx, s.ticket_type_id, voided.count)
    await tx.$executeRaw(Prisma.sql`UPDATE experience_bookings SET status = 'canceled', updated_at = now() WHERE id = ${bookingId}`)
    await audit(actor, 'section_released', bookingId, { section: row.section_code }, tx)
  })
  return { ok: true, state: 'requested' }
}
