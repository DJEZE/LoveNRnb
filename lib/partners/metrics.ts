import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { computeSettlement, EMPTY_TERMS, type AgreementTerms, type SettlementFigures, type SettlementResult } from './revenue'
import { loadAgreements, loadEventTerms, loadExternal, loadProfiles, type Agreement, type ExternalEntry } from './store'

/**
 * Venue-level numbers. Only counts, amounts and times are read: no buyer names, emails or phones are ever
 * selected, so nothing here can leak customer data. Buyer fees (platform revenue) are left out of every amount.
 */

export const COUNTED_ORDER_STATUSES = ['paid', 'partially_refunded', 'refunded', 'disputed'] as const
const LIVE_TICKET = new Set(['issued', 'transferred', 'checked_in'])

export type TierClass = 'paid' | 'free' | 'comp'

export type RawTier = { id: string; name: string; kind: string; priceCents: number; inventoryCap: number; soldCount: number; admits: number; bundleSize: number }
export type RawOrder = { id: string; status: string; faceCents: number; discountCents: number; totalCents: number; stripeFeeCents: number | null; paidAt: Date | null; createdAt: Date; isDoor: boolean; refundedCents: number }
export type RawTicket = { orderId: string; ticketTypeId: string; status: string; checkedInAt: Date | null }

export function tierClass(t: Pick<RawTier, 'kind' | 'priceCents'>): TierClass {
  if (t.kind === 'comp' || t.kind === 'staff') return 'comp'
  return t.priceCents > 0 ? 'paid' : 'free'
}

/** Ticket money for one order: face after discount, less the face share of refunds. Never negative. */
export function orderNetFace(o: Pick<RawOrder, 'faceCents' | 'discountCents' | 'totalCents' | 'refundedCents'>): { grossCents: number; refundCents: number; netCents: number } {
  const gross = Math.max(0, o.faceCents - o.discountCents)
  if (gross === 0) return { grossCents: 0, refundCents: 0, netCents: 0 }
  // A refund may include buyer fees; only the face part comes off ticket revenue.
  const refund = o.totalCents > 0 ? Math.min(gross, Math.round((Math.max(0, o.refundedCents) * gross) / o.totalCents)) : 0
  return { grossCents: gross, refundCents: refund, netCents: gross - refund }
}

function dayKey(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}
function hourKey(d: Date, timeZone: string) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(d))
}

export type EventSummary = ReturnType<typeof summarizeEvent>

export function summarizeEvent(input: {
  tiers: RawTier[]
  orders: RawOrder[]
  tickets: RawTicket[]
  timeZone: string
  capacity: number | null
  ended: boolean
}) {
  const tierById = new Map(input.tiers.map((t) => [t.id, t]))
  const counted = input.orders.filter((o) => (COUNTED_ORDER_STATUSES as readonly string[]).includes(o.status))
  const countedIds = new Set(counted.map((o) => o.id))
  const live = input.tickets.filter((t) => countedIds.has(t.orderId) && LIVE_TICKET.has(t.status))

  const admitsOf = (t: RawTier | undefined) => (t ? Math.max(1, Math.round(t.admits / Math.max(1, t.bundleSize))) : 1)
  const by = { paid: { tickets: 0, checkedIn: 0 }, free: { tickets: 0, checkedIn: 0 }, comp: { tickets: 0, checkedIn: 0 } }
  let admissions = 0
  let admitted = 0
  for (const t of live) {
    const tier = tierById.get(t.ticketTypeId)
    const cls = tier ? tierClass(tier) : 'paid'
    by[cls].tickets += 1
    admissions += admitsOf(tier)
    if (t.status === 'checked_in') {
      by[cls].checkedIn += 1
      admitted += admitsOf(tier)
    }
  }

  let gross = 0, refunds = 0, net = 0, onlineNet = 0, doorNet = 0, onlineFees = 0, doorFees = 0, paidOrders = 0
  for (const o of counted) {
    const m = orderNetFace(o)
    gross += m.grossCents
    refunds += m.refundCents
    net += m.netCents
    if (m.grossCents > 0) paidOrders += 1
    if (o.isDoor) {
      doorNet += m.netCents
      doorFees += o.stripeFeeCents ?? 0
    } else {
      onlineNet += m.netCents
      onlineFees += o.stripeFeeCents ?? 0
    }
  }

  const ticketsByOrder = new Map<string, number>()
  for (const t of live) ticketsByOrder.set(t.orderId, (ticketsByOrder.get(t.orderId) ?? 0) + 1)
  const daily = new Map<string, { tickets: number; cents: number }>()
  const hourly = Array.from({ length: 24 }, () => 0)
  for (const o of counted) {
    const when = o.paidAt ?? o.createdAt
    const day = dayKey(when, input.timeZone)
    const row = daily.get(day) ?? { tickets: 0, cents: 0 }
    row.tickets += ticketsByOrder.get(o.id) ?? 0
    row.cents += orderNetFace(o).netCents
    daily.set(day, row)
    hourly[hourKey(when, input.timeZone)] += ticketsByOrder.get(o.id) ?? 0
  }

  const checkins = live.filter((t) => t.checkedInAt).map((t) => t.checkedInAt as Date).sort((a, b) => a.getTime() - b.getTime())
  const checkinBuckets = new Map<string, number>()
  for (const at of checkins) {
    const slot = new Date(Math.floor(at.getTime() / 900_000) * 900_000)
    const label = new Intl.DateTimeFormat('en-US', { timeZone: input.timeZone, hour: 'numeric', minute: '2-digit' }).format(slot)
    checkinBuckets.set(label, (checkinBuckets.get(label) ?? 0) + 1)
  }

  const byTier = input.tiers.map((tier) => {
    const tierTickets = live.filter((t) => t.ticketTypeId === tier.id)
    // Revenue per tier: each order's net face shared across its tickets by tier price.
    return {
      id: tier.id,
      name: tier.name,
      class: tierClass(tier),
      priceCents: tier.priceCents,
      capacity: tier.inventoryCap,
      sold: tierTickets.length,
      remaining: Math.max(0, tier.inventoryCap - tier.soldCount),
      checkedIn: tierTickets.filter((t) => t.status === 'checked_in').length,
      revenueCents: 0,
    }
  })
  const tierIndex = new Map(byTier.map((t) => [t.id, t]))
  const ticketsOfOrder = new Map<string, RawTicket[]>()
  for (const t of live) ticketsOfOrder.set(t.orderId, [...(ticketsOfOrder.get(t.orderId) ?? []), t])
  for (const o of counted) {
    const its = ticketsOfOrder.get(o.id) ?? []
    const weights = its.map((t) => tierById.get(t.ticketTypeId)?.priceCents ?? 0)
    const total = weights.reduce((s, w) => s + w, 0)
    const netCents = orderNetFace(o).netCents
    if (total <= 0 || netCents <= 0) continue
    let given = 0
    its.forEach((t, i) => {
      const share = i === its.length - 1 ? netCents - given : Math.round((netCents * weights[i]) / total)
      given += share
      const row = tierIndex.get(t.ticketTypeId)
      if (row) row.revenueCents += share
    })
  }

  const inventory = input.tiers.reduce((s, t) => s + t.inventoryCap, 0)
  const remaining = input.tiers.reduce((s, t) => s + Math.max(0, t.inventoryCap - t.soldCount), 0)
  const soldTickets = live.length
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null)

  return {
    ticketsSold: soldTickets,
    paidTickets: by.paid.tickets,
    freeRsvps: by.free.tickets,
    compTickets: by.comp.tickets,
    admissions,
    grossCents: gross,
    refundCents: refunds,
    netCents: net,
    onlineNetCents: onlineNet,
    doorNetCents: doorNet,
    onlineFeeCents: onlineFees,
    doorFeeCents: doorFees,
    orders: counted.length,
    paidOrders,
    avgOrderCents: paidOrders ? Math.round(net / paidOrders) : 0,
    avgTicketCents: by.paid.tickets ? Math.round(net / by.paid.tickets) : 0,
    inventory,
    remaining,
    soldPct: pct(soldTickets, inventory),
    checkedIn: by.paid.checkedIn + by.free.checkedIn + by.comp.checkedIn,
    admitted,
    paidCheckedIn: by.paid.checkedIn,
    freeCheckedIn: by.free.checkedIn,
    compCheckedIn: by.comp.checkedIn,
    unscanned: soldTickets - (by.paid.checkedIn + by.free.checkedIn + by.comp.checkedIn),
    paidCheckinRate: pct(by.paid.checkedIn, by.paid.tickets),
    rsvpConversionRate: pct(by.free.checkedIn, by.free.tickets),
    noShowRate: input.ended && soldTickets > 0 ? Math.round((1 - (by.paid.checkedIn + by.free.checkedIn + by.comp.checkedIn) / soldTickets) * 1000) / 10 : null,
    capacity: input.capacity,
    capacityUsedPct: input.capacity ? pct(admitted, input.capacity) : null,
    byTier,
    daily: [...daily.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, v]) => ({ day, ...v })),
    hourly,
    checkinsOverTime: [...checkinBuckets.entries()].map(([label, count]) => ({ label, count })),
  }
}

export type VenueEvent = {
  id: string; name: string; slug: string; status: string; startsAt: Date; endsAt: Date | null; doorsAt: Date
  agePolicy: string; ageMinimum: number; admissionCap: number | null; imageUrl: string | null; timeZone: string
  series: string | null; agreementFamily: string | null
}

/** Every non-draft, non-sample event whose venue_id is this venue. New and reassigned events follow automatically. */
export async function loadVenueEvents(venueId: string): Promise<VenueEvent[]> {
  const events = await getPrisma().event.findMany({
    where: { venueId, isSample: false, status: { not: 'draft' } },
    select: { id: true, name: true, slug: true, status: true, startsAt: true, endsAt: true, doorsAt: true, agePolicy: true, ageMinimum: true, admissionCap: true, flyerUrl: true, heroImageUrl: true, venue: { select: { timezone: true } } },
    orderBy: { startsAt: 'desc' },
  })
  const terms = await loadEventTerms(events.map((e) => e.id))
  return events.map((e) => ({
    id: e.id, name: e.name, slug: e.slug, status: e.status, startsAt: e.startsAt, endsAt: e.endsAt, doorsAt: e.doorsAt,
    agePolicy: e.agePolicy, ageMinimum: e.ageMinimum, admissionCap: e.admissionCap,
    imageUrl: e.flyerUrl || e.heroImageUrl || null, timeZone: e.venue.timezone || 'America/Chicago',
    series: terms.get(e.id)?.series ?? null, agreementFamily: terms.get(e.id)?.agreementFamily ?? null,
  }))
}

export function eventPhase(e: Pick<VenueEvent, 'startsAt' | 'endsAt' | 'status'>, now = new Date()): 'upcoming' | 'live' | 'past' | 'cancelled' {
  if (e.status === 'cancelled') return 'cancelled'
  const end = e.endsAt ?? new Date(e.startsAt.getTime() + 6 * 3_600_000)
  if (now < e.startsAt) return 'upcoming'
  if (now <= end) return 'live'
  return 'past'
}

async function loadRaw(eventIds: string[]) {
  const prisma = getPrisma()
  if (eventIds.length === 0) return { tiers: [], orders: [], tickets: [] as (RawTicket & { eventId: string })[] }
  const [tiers, orders, refunds, tickets, doorRows] = await Promise.all([
    prisma.ticketType.findMany({ where: { eventId: { in: eventIds } }, select: { id: true, eventId: true, name: true, kind: true, priceCents: true, inventoryCap: true, soldCount: true, admits: true, bundleSize: true } }),
    prisma.order.findMany({ where: { eventId: { in: eventIds }, status: { in: [...COUNTED_ORDER_STATUSES] } }, select: { id: true, eventId: true, status: true, faceCents: true, discountCents: true, totalCents: true, stripeFeeCents: true, paidAt: true, createdAt: true } }),
    prisma.refund.groupBy({ by: ['orderId'], where: { order: { eventId: { in: eventIds } } }, _sum: { amountCents: true } }),
    prisma.ticket.findMany({ where: { eventId: { in: eventIds } }, select: { orderId: true, eventId: true, ticketTypeId: true, status: true, checkedInAt: true } }),
    prisma.$queryRaw<{ order_id: string }[]>(Prisma.sql`
      SELECT d.order_id FROM door_sales d JOIN orders o ON o.id = d.order_id WHERE o.event_id IN (${Prisma.join(eventIds)})`).catch(() => []),
  ])
  const refunded = new Map(refunds.map((r) => [r.orderId, r._sum.amountCents ?? 0]))
  const door = new Set(doorRows.map((r) => r.order_id))
  return {
    tiers: tiers.map((t) => ({ ...t, kind: String(t.kind) })),
    orders: orders.map((o) => ({ ...o, status: String(o.status), isDoor: door.has(o.id), refundedCents: refunded.get(o.id) ?? 0 })),
    tickets: tickets.map((t) => ({ ...t, status: String(t.status) })),
  }
}

export async function loadEventSummaries(events: VenueEvent[], venueCapacity: number | null, now = new Date()) {
  const raw = await loadRaw(events.map((e) => e.id))
  const out = new Map<string, EventSummary>()
  for (const e of events) {
    out.set(e.id, summarizeEvent({
      tiers: raw.tiers.filter((t) => t.eventId === e.id),
      orders: raw.orders.filter((o) => o.eventId === e.id),
      tickets: raw.tickets.filter((t) => t.eventId === e.id),
      timeZone: e.timeZone,
      capacity: e.admissionCap ?? venueCapacity,
      ended: eventPhase(e, now) === 'past',
    }))
  }
  return out
}

export function figuresFor(summary: EventSummary, external: ExternalEntry[]): SettlementFigures & { reportedCents: number; reconciledCents: number } {
  const sum = (kinds: string[]) => external.filter((x) => kinds.includes(x.kind)).reduce((s, x) => s + x.amountCents, 0)
  return {
    onlineNetCents: summary.onlineNetCents,
    platformDoorNetCents: summary.doorNetCents,
    onlineProcessingFeeCents: summary.onlineFeeCents,
    doorProcessingFeeCents: summary.doorFeeCents,
    externalDoor: external.filter((x) => x.kind === 'door_cash' || x.kind === 'door_card').map((x) => ({ cents: x.amountCents, collectedBy: x.collectedBy })),
    barSalesCents: sum(['bar']),
    deductionCents: sum(['deduction']),
    adjustmentCents: sum(['adjustment']),
    reportedCents: external.filter((x) => x.status === 'reported' && x.kind !== 'adjustment' && x.kind !== 'deduction').reduce((s, x) => s + x.amountCents, 0),
    reconciledCents: external.filter((x) => x.status === 'reconciled' && x.kind !== 'adjustment' && x.kind !== 'deduction').reduce((s, x) => s + x.amountCents, 0),
  }
}

export type EventFinance = {
  agreement: Agreement | null
  figures: ReturnType<typeof figuresFor>
  estimate: SettlementResult | null
  external: ExternalEntry[]
}

/** Estimated split for each event, using the agreement an admin attached to it (none = no estimate). */
export async function loadVenueFinance(venueId: string, events: VenueEvent[], summaries: Map<string, EventSummary>) {
  const [agreements, external] = await Promise.all([loadAgreements(venueId), loadExternal(events.map((e) => e.id))])
  const byFamily = new Map(agreements.map((a) => [a.familyId, a]))
  const out = new Map<string, EventFinance>()
  for (const e of events) {
    const summary = summaries.get(e.id)
    if (!summary) continue
    const ext = external.filter((x) => x.eventId === e.id)
    const agreement = e.agreementFamily ? byFamily.get(e.agreementFamily) ?? null : null
    const figures = figuresFor(summary, ext)
    out.set(e.id, { agreement, figures, estimate: agreement ? computeSettlement(agreement.terms, figures) : null, external: ext })
  }
  return out
}

export async function venueProfile(venueId: string) {
  const [profile] = await loadProfiles([venueId])
  const venue = await getPrisma().venue.findUnique({ where: { id: venueId }, select: { id: true, name: true, city: true, state: true, timezone: true } })
  if (!venue) return null
  return {
    venueId,
    name: profile?.displayName || venue.name,
    logoUrl: profile?.logoUrl ?? null,
    capacity: profile?.capacity ?? null,
    agePolicy: profile?.agePolicy ?? null,
    city: venue.city,
    state: venue.state,
    timeZone: venue.timezone || 'America/Chicago',
  }
}

export function termsOrEmpty(a: Agreement | null): AgreementTerms {
  return a?.terms ?? EMPTY_TERMS
}
