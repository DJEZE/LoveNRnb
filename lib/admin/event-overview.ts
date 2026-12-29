import { firstFlyer } from '@/lib/mobile-events'
import { absoluteUrl, publicOrigin } from '@/lib/mobile-url'
import { loadRevenueSplit } from '@/lib/admin/revenue'
import { getPrisma } from '@/lib/tickets/db'
import { chicagoDay } from '@/lib/tickets/event-views'
import { publicEventUrl } from '@/lib/tickets/public-url'

/** All visits to the event page, and the ones that came from tagged links (most first). */
export async function loadPageVisits(eventId: string): Promise<{ pageVisits: number; byLink: { ref: string; views: number }[] }> {
  const prisma = getPrisma()
  const [total, links] = await Promise.all([
    prisma.eventDailyView.aggregate({ where: { eventId }, _sum: { views: true } }),
    prisma.eventTrackingLinkView.groupBy({ by: ['ref'], where: { eventId }, _sum: { views: true }, orderBy: { _sum: { views: 'desc' } }, take: 50 }),
  ])
  return { pageVisits: total._sum.views ?? 0, byLink: links.map((l) => ({ ref: l.ref, views: l._sum.views ?? 0 })) }
}

/** True only when an admin switched Tap to Pay off for this event. */
export async function inPersonPaymentsOff(eventId: string): Promise<boolean> {
  const event = await getPrisma().event.findUnique({ where: { id: eventId }, select: { inPersonPaymentsEnabled: true } })
  return event?.inPersonPaymentsEnabled === false
}

/** The last seven Central-time days, oldest first. */
export function lastSevenDays(now: Date): string[] {
  const today = new Date(`${chicagoDay(now)}T12:00:00Z`).getTime()
  return Array.from({ length: 7 }, (_, i) => new Date(today - (6 - i) * 86_400_000).toISOString().slice(0, 10))
}

/** "Nov 21, 2026 · 7:00 pm CST" in the venue's time zone. */
export function overviewWhen(startsAt: Date, timeZone: string): string {
  const date = new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric', year: 'numeric' }).format(startsAt)
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).formatToParts(startsAt)
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${date} · ${pick('hour')}:${pick('minute')} ${pick('dayPeriod').toLowerCase()} ${pick('timeZoneName')}`
}

/** Everything on the app's Event Overview. Revenue and tickets sold use the same rules as the web admin's Analytics tab. */
export async function loadEventOverview(eventId: string, now = new Date()) {
  const prisma = getPrisma()
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      id: true, slug: true, name: true, startsAt: true, flyerUrl: true, heroImageUrl: true, inPersonPaymentsEnabled: true,
      venue: { select: { timezone: true } },
    },
  })
  if (!event) return null
  const days = lastSevenDays(now)
  const [split, sold, visits, viewRows, soldRows, statuses] = await Promise.all([
    loadRevenueSplit(eventId),
    prisma.ticketType.aggregate({ where: { eventId }, _sum: { soldCount: true } }),
    loadPageVisits(eventId),
    prisma.eventDailyView.findMany({ where: { eventId, day: { in: days } }, select: { day: true, views: true } }),
    prisma.$queryRaw<{ day: string; sold: bigint }[]>`
      SELECT x.day, SUM(x.quantity) AS sold FROM (
        SELECT to_char(COALESCE(o.paid_at, o.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD') AS day, i.quantity
        FROM orders o JOIN order_items i ON i.order_id = o.id
        WHERE o.event_id = ${eventId} AND o.status IN ('paid','partially_refunded','disputed')
      ) x WHERE x.day >= ${days[0]} GROUP BY x.day`,
    // The same tickets the scanner knows: void, refunded and transferred ones can't come in.
    prisma.ticket.groupBy({ by: ['status'], where: { eventId, status: { in: ['issued', 'checked_in'] } }, _count: true }),
  ])
  const viewsOn = new Map(viewRows.map((r) => [r.day, r.views]))
  const soldOn = new Map(soldRows.map((r) => [r.day, Number(r.sold)]))
  const count = (status: string) => statuses.find((s) => s.status === status)?._count ?? 0
  const scannedCount = count('checked_in')
  const leftCount = count('issued')
  return {
    event: {
      id: event.id,
      slug: event.slug,
      name: event.name,
      startsAt: event.startsAt.toISOString(),
      when: overviewWhen(event.startsAt, event.venue.timezone || 'America/Chicago'),
      coverImage: absoluteUrl(event.heroImageUrl ?? firstFlyer(event.flyerUrl)),
      url: publicEventUrl(event.slug, publicOrigin()),
      inPersonPaymentsEnabled: event.inPersonPaymentsEnabled,
    },
    kpis: {
      ticketRevenueCents: split.ticketRevenueCents,
      ticketingFeesCents: split.ticketingFeesCents,
      taxCents: split.taxCents,
      grossCollectedCents: split.grossCollectedCents,
      /** Same as grossCollectedCents. Phones that have not updated yet still read this name. */
      netRevenueCents: split.grossCollectedCents,
      ticketsSold: sold._sum.soldCount ?? 0,
      pageVisits: visits.pageVisits,
    },
    daily: days.map((day) => ({ day, views: viewsOn.get(day) ?? 0, ticketsSold: soldOn.get(day) ?? 0 })),
    scans: { scannedCount, totalAdmissions: scannedCount + leftCount, leftCount },
  }
}
