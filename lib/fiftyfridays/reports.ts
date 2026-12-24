import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { DEFAULT_BAR_TERMS, DEFAULT_EXPENSES, parseBarTerms, parseExpenses, weeklyPnl, type BarTerms, type Expense } from './finance'
import { sectionStates, type Session } from './store'

export type Booking = {
  id: string; kind: string; status: string; section: string | null; name: string; email: string; phone: string | null; party: number; quantity: number; occasion: string | null
  notes: string | null; promoterId: string | null; promoter: string | null; faceCents: number; createdAt: Date; orderNumber: string | null; bottles: number | null; commission: string | null
}
type Row = { id: string; kind: string; status: string; section_code: string | null; name: string; email: string; phone: string | null; party_size: number; quantity: number; occasion: string | null; notes: string | null; promoter_id: string | null; promoter: string | null; face_cents: number; created_at: Date; public_number: string | null; bottle_minimum: number | null; commission: string | null }

/** Bookings of one Friday. `promoterId` is a hard filter in the query: a promoter's page can only ever load their own rows. */
export async function loadBookings(sessionId: string, filter: { promoterId?: string; kinds?: string[] } = {}): Promise<Booking[]> {
  const rows = await getPrisma().$queryRaw<Row[]>(Prisma.sql`
    SELECT b.*, p.name AS promoter, o.public_number, s.bottle_minimum, c.status AS commission FROM experience_bookings b
    LEFT JOIN promoters p ON p.id = b.promoter_id LEFT JOIN orders o ON o.id = b.order_id LEFT JOIN promoter_commissions c ON c.booking_id = b.id
    LEFT JOIN session_sections s ON s.session_id = b.session_id AND s.code = b.section_code
    WHERE b.session_id = ${sessionId} AND b.status NOT IN ('pending_payment','expired')
      ${filter.promoterId !== undefined ? Prisma.sql`AND b.promoter_id = ${filter.promoterId}` : Prisma.empty}
      ${filter.kinds ? Prisma.sql`AND b.kind IN (${Prisma.join(filter.kinds)})` : Prisma.empty}
    ORDER BY b.created_at DESC`)
  return rows.map((r) => ({
    id: r.id, kind: r.kind, status: r.status, section: r.section_code, name: r.name, email: r.email, phone: r.phone, party: r.party_size, quantity: r.quantity, occasion: r.occasion, notes: r.notes,
    promoterId: r.promoter_id, promoter: r.promoter, faceCents: r.face_cents, createdAt: r.created_at, orderNumber: r.public_number, bottles: r.bottle_minimum, commission: r.commission,
  }))
}

export type SessionFinance = { sectionBottleCents: number | null; generalBarCents: number | null; sponsorshipCents: number; otherRevenueCents: number; expenses: Expense[]; barTerms: BarTerms }
export async function loadFinance(sessionId: string): Promise<SessionFinance> {
  const [r] = await getPrisma().$queryRaw<{ section_bottle_cents: number | null; general_bar_cents: number | null; sponsorship_cents: number; other_revenue_cents: number; expenses: unknown; bar_terms: unknown }[]>(Prisma.sql`SELECT * FROM session_finance WHERE session_id = ${sessionId}`)
  if (r) return { sectionBottleCents: r.section_bottle_cents, generalBarCents: r.general_bar_cents, sponsorshipCents: r.sponsorship_cents, otherRevenueCents: r.other_revenue_cents, expenses: parseExpenses(r.expenses), barTerms: parseBarTerms(r.bar_terms) }
  // Not reported yet: use the most recently saved contract terms, so they are confirmed once, not every week.
  const [last] = await getPrisma().$queryRaw<{ bar_terms: unknown }[]>(Prisma.sql`SELECT bar_terms FROM session_finance ORDER BY updated_at DESC LIMIT 1`)
  return { sectionBottleCents: null, generalBarCents: null, sponsorshipCents: 0, otherRevenueCents: 0, expenses: DEFAULT_EXPENSES, barTerms: last ? parseBarTerms(last.bar_terms) : DEFAULT_BAR_TERMS }
}

/** Every number on the overview and the P&L for one Friday, from orders, tickets and staff reports. */
export async function sessionReport(session: Session, now = new Date()) {
  const db = getPrisma()
  const [counts, money, people, sections, finance] = await Promise.all([
    db.$queryRaw<{ kind: string; n: bigint; guests: bigint; arrived: bigint }[]>(Prisma.sql`
      SELECT kind, SUM(quantity) AS n, SUM(party_size) AS guests, SUM(CASE WHEN status = 'checked_in' THEN 1 ELSE 0 END) AS arrived
      FROM experience_bookings WHERE session_id = ${session.id} AND status IN ('confirmed','checked_in','converted') GROUP BY kind`),
    // Refunds come off the ticket price first, then the buyer fee. Stripe's cost is not returned on a refund.
    db.$queryRaw<{ kind: string; face: bigint; fees: bigint; stripe: bigint }[]>(Prisma.sql`
      SELECT b.kind, SUM(GREATEST(0, o.face_cents - o.discount_cents - COALESCE(r.amt, 0))) AS face,
        SUM(o.buyer_fee_cents - LEAST(o.buyer_fee_cents, GREATEST(0, COALESCE(r.amt, 0) - (o.face_cents - o.discount_cents)))) AS fees,
        SUM(CASE WHEN o.total_cents > 0 THEN COALESCE(o.stripe_fee_cents, ROUND(o.total_cents * 0.029) + 30) ELSE 0 END) AS stripe
      FROM experience_bookings b JOIN orders o ON o.id = b.order_id LEFT JOIN (SELECT order_id, SUM(amount_cents) AS amt FROM refunds GROUP BY order_id) r ON r.order_id = o.id
      WHERE b.session_id = ${session.id} AND o.status IN ('paid','partially_refunded','refunded') GROUP BY b.kind`),
    db.$queryRaw<{ tickets: bigint; scanned: bigint; owed: bigint | null }[]>(Prisma.sql`
      SELECT COUNT(*) AS tickets, COUNT(*) FILTER (WHERE t.status = 'checked_in') AS scanned,
        (SELECT SUM(c.amount_cents) FROM promoter_commissions c JOIN experience_bookings b ON b.id = c.booking_id WHERE b.session_id = ${session.id} AND c.status <> 'reversed') AS owed
      FROM tickets t WHERE t.event_id = ${session.eventId} AND t.status IN ('issued','transferred','checked_in')`),
    sectionStates(session.id, now),
    loadFinance(session.id),
  ])
  const count = (k: string) => Number(counts.find((c) => c.kind === k)?.n ?? 0)
  const cents = (k: string, f: 'face' | 'fees' | 'stripe') => Number(money.find((m) => m.kind === k)?.[f] ?? 0)
  const all = (f: 'fees' | 'stripe') => money.reduce((s, m) => s + Number(m[f]), 0)
  const ladies = counts.find((c) => c.kind === 'ladies_rsvp')
  const admissionCents = cents('admission', 'face')
  const sectionFeesCents = cents('section', 'face')
  const owed = Number(people[0]?.owed ?? 0)
  const retainedFeesCents = all('fees') - all('stripe')
  return {
    ladiesRsvps: count('ladies_rsvp'), rsvps: count('ladies_rsvp') + count('guestlist'), paidTickets: count('admission'), comps: count('comp'), guestlist: count('guestlist'),
    paidSections: count('section'), celebrationSections: count('celebration'),
    sectionGuests: counts.filter((c) => c.kind === 'section' || c.kind === 'celebration').reduce((s, c) => s + Number(c.guests), 0),
    availableSections: sections.filter((s) => s.status === 'available').length, sections,
    rsvpArrivalRate: ladies && Number(ladies.n) ? Math.round((Number(ladies.arrived) / Number(ladies.n)) * 100) : null,
    checkIns: Number(people[0]?.scanned ?? 0), tickets: Number(people[0]?.tickets ?? 0),
    admissionCents, sectionFeesCents, owedCents: owed, retainedFeesCents, finance,
    pnl: weeklyPnl({ admissionCents, retainedFeesCents, sectionFeesCents, promoterCommissionCents: owed, ...finance }),
  }
}
export type SessionReport = Awaited<ReturnType<typeof sessionReport>>

export type PromoterStats = { id: string; name: string; code: string; active: boolean; sections: number; rsvps: number; celebrations: number; guestlist: number; pending: number; earned: number; approved: number; paid: number }
/** Bookings are for one Friday; commission balances are all-time. */
export async function promoterStats(sessionId: string | null, onlyId?: string): Promise<PromoterStats[]> {
  const rows = await getPrisma().$queryRaw<{ id: string; name: string; code: string; active: boolean; kind: string | null; n: bigint }[]>(Prisma.sql`
    SELECT p.id, p.name, p.code, (p.active AND m.active) AS active, b.kind, COUNT(b.id) AS n
    FROM experience_members m JOIN promoters p ON p.id = m.promoter_id LEFT JOIN experience_bookings b ON b.promoter_id = p.id AND b.session_id = ${sessionId} AND b.status IN ('confirmed','checked_in','converted','pending_approval')
    WHERE m.role = 'promoter' ${onlyId !== undefined ? Prisma.sql`AND p.id = ${onlyId}` : Prisma.empty} GROUP BY p.id, p.name, p.code, p.active, m.active, b.kind`)
  const money = await getPrisma().$queryRaw<{ promoter_id: string; status: string; c: bigint }[]>(Prisma.sql`
    SELECT promoter_id, status, SUM(amount_cents) AS c FROM promoter_commissions ${onlyId !== undefined ? Prisma.sql`WHERE promoter_id = ${onlyId}` : Prisma.empty} GROUP BY promoter_id, status`)
  const out = new Map<string, PromoterStats>()
  for (const r of rows) {
    const p = out.get(r.id) ?? { id: r.id, name: r.name, code: r.code, active: r.active, sections: 0, rsvps: 0, celebrations: 0, guestlist: 0, pending: 0, earned: 0, approved: 0, paid: 0 }
    const n = Number(r.n)
    if (r.kind === 'section') p.sections = n
    if (r.kind === 'ladies_rsvp') p.rsvps = n
    if (r.kind === 'celebration') p.celebrations = n
    if (r.kind === 'guestlist') p.guestlist = n
    out.set(r.id, p)
  }
  for (const m of money) {
    const p = out.get(m.promoter_id)
    if (p && (m.status === 'pending' || m.status === 'earned' || m.status === 'approved' || m.status === 'paid')) p[m.status] = Number(m.c)
  }
  return [...out.values()].sort((a, b) => b.sections - a.sections || b.rsvps - a.rsvps || a.name.localeCompare(b.name))
}

export type Commission = { id: string; promoterId: string; promoter: string; amountCents: number; status: string; date: string; section: string | null; guest: string; reference: string | null }
export async function loadCommissions(onlyId?: string): Promise<Commission[]> {
  const rows = await getPrisma().$queryRaw<{ id: string; promoter_id: string; promoter: string; amount_cents: number; status: string; session_date: Date; section_code: string | null; name: string; reference: string | null }[]>(Prisma.sql`
    SELECT c.*, p.name AS promoter, s.session_date, b.section_code, b.name FROM promoter_commissions c JOIN promoters p ON p.id = c.promoter_id
    JOIN experience_bookings b ON b.id = c.booking_id JOIN experience_sessions s ON s.id = b.session_id ${onlyId !== undefined ? Prisma.sql`WHERE c.promoter_id = ${onlyId}` : Prisma.empty}
    ORDER BY s.session_date DESC, p.name LIMIT 1000`)
  return rows.map((r) => ({ id: r.id, promoterId: r.promoter_id, promoter: r.promoter, amountCents: r.amount_cents, status: r.status, date: r.session_date.toISOString().slice(0, 10), section: r.section_code, guest: r.name, reference: r.reference }))
}

export type SyncRow = { id: string; provider: string; status: string; attempts: number; note: string | null; email: string; updatedAt: Date }
export async function syncOverview(): Promise<{ counts: { provider: string; status: string; n: number }[]; recent: SyncRow[] }> {
  const db = getPrisma()
  const [counts, recent] = await Promise.all([
    db.$queryRaw<{ provider: string; status: string; n: bigint }[]>(Prisma.sql`SELECT provider, status, COUNT(*) AS n FROM marketing_sync_jobs GROUP BY provider, status ORDER BY provider, status`),
    db.$queryRaw<{ id: string; provider: string; status: string; attempts: number; note: string | null; email: string; updated_at: Date }[]>(Prisma.sql`
      SELECT j.*, b.email FROM marketing_sync_jobs j JOIN experience_bookings b ON b.id = j.booking_id ORDER BY (j.status = 'failed') DESC, j.updated_at DESC LIMIT 100`),
  ])
  return { counts: counts.map((c) => ({ ...c, n: Number(c.n) })), recent: recent.map((r) => ({ id: r.id, provider: r.provider, status: r.status, attempts: r.attempts, note: r.note, email: r.email, updatedAt: r.updated_at })) }
}

/** "2027-01", "2027-Q1", "2027" */
export function periodKey(date: string, by: 'week' | 'month' | 'quarter' | 'year'): string {
  if (by === 'week') return date
  if (by === 'month') return date.slice(0, 7)
  if (by === 'quarter') return `${date.slice(0, 4)}-Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`
  return date.slice(0, 4)
}
