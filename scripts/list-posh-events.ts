/**
 * READ ONLY. Lists events whose text or URL fields contain "posh",
 * and every published event with whether it has an on-sale ticket tier.
 * Never updates or deletes.
 *
 * Usage: npx tsx scripts/list-posh-events.ts
 * Requires DATABASE_URL. DIRECT_URL defaults to DATABASE_URL for this process only.
 */
import { PrismaClient } from '@prisma/client'
import { ticketsIssuedPerPurchase } from '../lib/tickets/bundle'
import { publicVisible } from '../lib/tickets/visibility'

const NEEDLE = 'posh'

type TierRow = {
  id: string
  name: string
  kind: string
  visibility: string
  isActive: boolean
  presaleOnly: boolean
  inventoryCap: number
  soldCount: number
  saleStartsAt: Date | null
  saleEndsAt: Date | null
  minPerOrder: number
  maxPerOrder: number
  admits: number
  bundleSize: number
  isTable: boolean
}

function tierOnSale(tier: TierRow, held: number, now: Date): boolean {
  if (!publicVisible(tier.kind)) return false
  if (!tier.isActive || tier.presaleOnly) return false
  if (tier.visibility === 'hidden') return false
  const remaining = Math.max(0, tier.inventoryCap - tier.soldCount - held)
  if (tier.saleStartsAt && tier.saleStartsAt > now) return false
  if (tier.saleEndsAt && tier.saleEndsAt <= now) return false
  if (remaining <= 0) return false
  const perPurchase = Math.max(ticketsIssuedPerPurchase(tier), 1)
  const selectable = Math.min(tier.maxPerOrder, Math.floor(remaining / perPurchase))
  return selectable >= tier.minPerOrder
}

function containsNeedle(value: string | null | undefined): boolean {
  return !!value && value.toLowerCase().includes(NEEDLE)
}

function mainUnavailable(reason: string): never {
  console.log(JSON.stringify({
    database: 'unavailable',
    reason,
    poshMatches: [],
    publishedEvents: [],
    eventsWithoutOnSaleTiers: [],
  }, null, 2))
  process.exit(2)
}

async function main() {
  if (!process.env.DATABASE_URL) {
    mainUnavailable('DATABASE_URL is not set. No database was queried.')
  }
  if (!process.env.DIRECT_URL) process.env.DIRECT_URL = process.env.DATABASE_URL

  const prisma = new PrismaClient()
  const now = new Date()
  try {
    const events = await prisma.event.findMany({
      include: {
        venue: true,
        performers: true,
        ticketTypes: true,
        ticketGroups: true,
        promoCodes: { select: { id: true, code: true } },
      },
      orderBy: { startsAt: 'asc' },
    })
    const holds = await prisma.inventoryHold.groupBy({
      by: ['ticketTypeId'],
      where: { status: 'active' },
      _sum: { admissions: true },
    })
    const heldByTier = new Map(holds.map((row) => [row.ticketTypeId, row._sum.admissions ?? 0]))
    const poshHolds = await prisma.inventoryHold.findMany({
      where: { checkoutUrl: { contains: NEEDLE, mode: 'insensitive' } },
      select: {
        id: true,
        checkoutUrl: true,
        ticketType: { select: { eventId: true, event: { select: { id: true, name: true, slug: true } } } },
      },
    })

    const poshMatches: {
      eventId: string
      eventName: string
      eventSlug: string
      model: string
      recordId: string
      field: string
      value: string | null
    }[] = []

    const push = (
      event: { id: string; name: string; slug: string },
      model: string,
      recordId: string,
      field: string,
      value: string | null | undefined,
    ) => {
      if (!containsNeedle(value)) return
      poshMatches.push({
        eventId: event.id,
        eventName: event.name,
        eventSlug: event.slug,
        model,
        recordId,
        field,
        value: value ?? null,
      })
    }

    for (const event of events) {
      push(event, 'Event', event.id, 'slug', event.slug)
      push(event, 'Event', event.id, 'name', event.name)
      push(event, 'Event', event.id, 'description', event.description)
      push(event, 'Event', event.id, 'longDescription', event.longDescription)
      push(event, 'Event', event.id, 'agePolicy', event.agePolicy)
      push(event, 'Event', event.id, 'dresscode', event.dresscode)
      push(event, 'Event', event.id, 'termsAndConditions', event.termsAndConditions)
      push(event, 'Event', event.id, 'flyerUrl', event.flyerUrl)
      push(event, 'Event', event.id, 'heroImageUrl', event.heroImageUrl)
      push(event, 'Event', event.id, 'spotifyTrackUrl', event.spotifyTrackUrl)
      push(event, 'Venue', event.venue.id, 'name', event.venue.name)
      push(event, 'Venue', event.venue.id, 'address', event.venue.address)
      push(event, 'Venue', event.venue.id, 'city', event.venue.city)
      push(event, 'Venue', event.venue.id, 'internalNotes', event.venue.internalNotes)
      for (const person of event.performers) {
        push(event, 'EventPerformer', person.id, 'name', person.name)
        push(event, 'EventPerformer', person.id, 'role', person.role)
        push(event, 'EventPerformer', person.id, 'photoUrl', person.photoUrl)
        push(event, 'EventPerformer', person.id, 'linkUrl', person.linkUrl)
      }
      for (const tier of event.ticketTypes) {
        push(event, 'TicketType', tier.id, 'name', tier.name)
        push(event, 'TicketType', tier.id, 'description', tier.description)
      }
      for (const group of event.ticketGroups) {
        push(event, 'TicketGroup', group.id, 'name', group.name)
        push(event, 'TicketGroup', group.id, 'description', group.description)
      }
      for (const promo of event.promoCodes) {
        push(event, 'PromoCode', promo.id, 'code', promo.code)
      }
    }
    for (const hold of poshHolds) {
      const event = hold.ticketType.event
      poshMatches.push({
        eventId: event.id,
        eventName: event.name,
        eventSlug: event.slug,
        model: 'InventoryHold',
        recordId: hold.id,
        field: 'checkoutUrl',
        value: hold.checkoutUrl,
      })
    }

    const publishedEvents = events
      .filter((event) => event.status === 'published')
      .map((event) => {
        const onSaleTiers = event.ticketTypes
          .filter((tier) => tierOnSale(tier, heldByTier.get(tier.id) ?? 0, now))
          .map((tier) => ({
            id: tier.id,
            name: tier.name,
            visibility: tier.visibility,
            kind: tier.kind,
          }))
        return {
          id: event.id,
          name: event.name,
          slug: event.slug,
          status: event.status,
          confirmation: event.confirmation,
          salesMode: event.salesMode,
          isSample: event.isSample,
          publiclyListed: event.confirmation === 'founder_confirmed',
          onSaleTierCount: onSaleTiers.length,
          hasOnSaleTier: onSaleTiers.length > 0,
          onSaleTiers,
        }
      })

    console.log(JSON.stringify({
      database: 'queried',
      queriedAt: now.toISOString(),
      note: 'Read only. Active holds were counted and not released. No rows were updated or deleted.',
      eventCount: events.length,
      statusCounts: events.reduce<Record<string, number>>((counts, event) => {
        counts[event.status] = (counts[event.status] ?? 0) + 1
        return counts
      }, {}),
      poshMatches,
      publishedEvents,
      eventsWithoutOnSaleTiers: publishedEvents
        .filter((event) => !event.hasOnSaleTier)
        .map((event) => ({ id: event.id, name: event.name, slug: event.slug, salesMode: event.salesMode, isSample: event.isSample })),
      festivalNameMatches: events
        .filter((event) => /fest/i.test(event.name) || /fest/i.test(event.slug))
        .map((event) => ({ id: event.id, name: event.name, slug: event.slug, status: event.status, confirmation: event.confirmation })),
    }, null, 2))
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(JSON.stringify({ database: 'error', message }))
  process.exit(1)
})
