import { notRecurring } from '@/lib/fiftyfridays/config'
import crypto from 'node:crypto'
import { unstable_cache } from 'next/cache'
import { eventSites, NO_HOSTS, type BrandSiteKey, type EventHosts } from '@/lib/hosts/label'
import { loadEventDestinations, loadEventHosts, loadOneEventHosts } from '@/lib/hosts/store'
import { withPhotoOverrides } from './event-photo-overrides'
import { loadPerPersonLimits } from './per-person'
import { customerValidLabel, customerValidNote, loadTypeScanRules, type TypeScanRule } from './type-scan-window'
import { formatWhen } from './money'
import { EVENT_TIME_ZONE } from './zoned-time'
import { publicVisible } from './visibility'
import { freshAt, loadAutoReleaseIds, nextChangeAt, withReleases, type Timed } from './auto-release'
import { isTableTier, ticketsInBundle, ticketsIssuedPerPurchase } from './bundle'
import { publicLineup, type PublicPerformer } from './performers'
import { sortTiersCheapestFirst } from './tier-order'
import { canonicalSpotifyTrackUrl } from '../spotify'
import { isPoshVipUrl, stripPoshUrls, usableExternalUrl } from './posh'
import { getPrisma } from './db'
import { lockTicketType, releaseSignaledHolds } from './inventory'

const publicEventWhere = {
  status: 'published' as const,
  confirmation: 'founder_confirmed' as const,
}

export type PublicTier = {
  id: string
  name: string
  description: string | null
  kind: string
  priceCents: number
  currency: string
  admits: number
  bundleSize: number
  isTable: boolean
  minPerOrder: number
  maxPerOrder: number
  remaining: number
  onSale: boolean
  reason: string | null
  selectable: number
  visibility: string
  requiresAccessCode: boolean
  groupId: string | null
  sortOrder: number
  /** Customer note when this ticket type has its own entry window: "Valid until 10:30 PM. You must arrive..." */
  entryNote?: string | null
  /** Short form: "Valid until 10:30 PM". */
  entryLabel?: string | null
}

export type PublicTicketGroup = {
  id: string
  name: string
  description: string | null
  sortOrder: number
  tiers: PublicTier[]
}

export type PublicEvent = {
  id: string
  slug: string
  name: string
  description: string
  longDescription: string | null
  agePolicy: string
  heroImageUrl: string | null
  extraImages: string[]   // parsed from flyerUrl JSON array
  isSample: boolean
  salesMode: string
  startsAt: string
  endsAt: string | null
  doorsAt: string
  doorsLabel: string
  showLabel: string
  venue: {
    name: string
    address: string
    city: string
    state: string
    postalCode: string
    timezone: string
  }
  tiers: PublicTier[]
  groups: PublicTicketGroup[]
  lineup: PublicPerformer[]
  spotifyTrackUrl: string | null
  brand: 'lovenrnb' | 'offthewall' | 'collab'
  /** Who is putting the event on ("Hosted by …"). Separate from brand and from the LoveNRnB ticketing platform. */
  hosts: EventHosts
  /** Brand websites this event is listed on (besides lovenrnb.com, which lists everything). */
  sites: BrandSiteKey[]
}

type TierRow = {
  id: string
  name: string
  description: string | null
  kind: string
  priceCents: number
  currency: string
  admits: number
  bundleSize: number
  isTable: boolean
  minPerOrder: number
  maxPerOrder: number
  inventoryCap: number
  soldCount: number
  saleStartsAt: Date | null
  saleEndsAt: Date | null
  presaleOnly: boolean
  isActive: boolean
  sortOrder: number
  visibility: string
  accessCode: string | null
  scheduledReleaseAt: Date | null
  groupId: string | null
}

function presentTier(tier: TierRow, held: number, timeZone: string, now: Date): PublicTier | null {
  if (!publicVisible(tier.kind)) return null
  if (!tier.isActive || tier.presaleOnly) return null
  if (tier.visibility === 'hidden') return null
  const remaining = Math.max(0, tier.inventoryCap - tier.soldCount - held)
  if (tier.saleStartsAt && tier.saleStartsAt > now) {
    return {
      ...base(tier, remaining),
      onSale: false,
      reason: `Sale starts ${formatWhen(tier.saleStartsAt, timeZone)}`,
      selectable: 0,
    }
  }
  if (tier.saleEndsAt && tier.saleEndsAt <= now) {
    return { ...base(tier, remaining), onSale: false, reason: 'Sale ended', selectable: 0 }
  }
  if (remaining <= 0) {
    return { ...base(tier, 0), onSale: false, reason: 'Sold out', selectable: 0 }
  }
  const perPurchase = ticketsIssuedPerPurchase(tier)
  const selectable = Math.min(tier.maxPerOrder, Math.floor(remaining / Math.max(perPurchase, 1)))
  if (selectable < tier.minPerOrder) {
    return { ...base(tier, remaining), onSale: false, reason: 'Not enough left for an order', selectable: 0 }
  }
  return { ...base(tier, remaining), onSale: true, reason: null, selectable }
}

function base(tier: TierRow, remaining: number) {
  const pack = isTableTier(tier) ? ticketsIssuedPerPurchase(tier) : ticketsInBundle(tier)
  return {
    id: tier.id,
    name: tier.name,
    description: tier.description ?? null,
    kind: tier.kind,
    priceCents: tier.priceCents,
    currency: tier.currency,
    admits: pack,
    // One number for the sheet. A row saved before bundle_size existed can still
    // have admits = 2 and bundle_size = 1; both public fields follow the pack.
    // A table is one ticket, even when the stored admits count was the guest count.
    bundleSize: pack,
    isTable: tier.isTable === true,
    minPerOrder: tier.minPerOrder,
    maxPerOrder: tier.maxPerOrder,
    remaining,
    visibility: tier.visibility,
    requiresAccessCode: tier.visibility === 'access_code' && !!tier.accessCode,
    groupId: tier.groupId,
    sortOrder: tier.sortOrder,
  }
}

async function sweepEvent(eventId: string): Promise<void> {
  const prisma = getPrisma()
  const tiers = await prisma.ticketType.findMany({
    where: { eventId },
    select: { id: true },
  })
  await Promise.all(
    tiers.map((tier) =>
      prisma.$transaction(async (tx) => {
        await lockTicketType(tx, tier.id)
        await releaseSignaledHolds(tx, tier.id)
      })
    )
  )
}

function toPublicEvent(
  event: {
    id: string
    slug: string
    name: string
    description: string
    longDescription: string | null
    agePolicy: string
    heroImageUrl: string | null
    flyerUrl: string | null
    isSample: boolean
    brand: string
    spotifyTrackUrl: string | null
    salesMode: string
    startsAt: Date
    endsAt: Date | null
    doorsAt: Date
    venue: PublicEvent['venue']
    ticketTypes: TierRow[]
    ticketGroups?: {
      id: string
      name: string
      description: string | null
      sortOrder: number
      isHidden: boolean
      createdAt?: Date
    }[]
    performers?: {
      id: string
      name: string
      role: string
      photoUrl: string | null
      linkUrl: string | null
      sortOrder: number
    }[]
  },
  heldByTier: Map<string, number>,
  now: Date,
): PublicEvent {
  const tiers = event.ticketTypes
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((tier) => presentTier(tier, heldByTier.get(tier.id) ?? 0, EVENT_TIME_ZONE, now))
    .filter((tier): tier is PublicTier => tier !== null)

  let extraImages: string[] = []
  if (event.flyerUrl && !isPoshVipUrl(event.flyerUrl)) {
    try {
      const parsed = JSON.parse(event.flyerUrl) as unknown
      if (Array.isArray(parsed)) {
        extraImages = parsed.filter((item): item is string => typeof item === 'string' && !isPoshVipUrl(item))
      }
    } catch { /* stored as plain string — ignore */ }
  }

  const photos = withPhotoOverrides(event.name, usableExternalUrl(event.heroImageUrl), extraImages)

  return {
    id: event.id,
    slug: event.slug,
    name: shownText(event.name, 'Event'),
    description: stripPoshUrls(event.description),
    longDescription: shownOptional(event.longDescription),
    agePolicy: shownText(event.agePolicy, ''),
    heroImageUrl: photos.cover,
    extraImages: photos.extra,
    isSample: event.isSample,
    salesMode: event.salesMode,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    doorsAt: event.doorsAt.toISOString(),
    doorsLabel: formatWhen(event.doorsAt, EVENT_TIME_ZONE),
    showLabel: formatWhen(event.startsAt, EVENT_TIME_ZONE),
    venue: {
      name: shownText(event.venue.name, 'Venue'),
      address: stripPoshUrls(event.venue.address),
      city: shownText(event.venue.city, ''),
      state: shownText(event.venue.state, ''),
      postalCode: event.venue.postalCode,
      timezone: event.venue.timezone,
    },
    tiers,
    groups: publicGroups(event.ticketGroups ?? [], tiers),
    lineup: publicLineup(event.performers ?? []),
    spotifyTrackUrl: canonicalSpotifyTrackUrl(event.spotifyTrackUrl),
    brand: (event.brand as 'lovenrnb' | 'offthewall' | 'collab') ?? 'lovenrnb',
    hosts: NO_HOSTS,
    sites: [],
  }
}

function shownText(value: string, fallback: string): string {
  const stripped = stripPoshUrls(value)
  if (stripped === value) return value
  return stripped.trim() || fallback
}

function shownOptional(value: string | null): string | null {
  if (value == null) return null
  const stripped = stripPoshUrls(value)
  if (stripped === value) return value
  return stripped.trim() ? stripped : null
}

function publicGroups(
  groups: { id: string; name: string; description: string | null; sortOrder: number; isHidden: boolean; createdAt?: Date }[],
  tiers: PublicTier[],
): PublicTicketGroup[] {
  return groups
    .filter((group) => !group.isHidden)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0))
    .map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      sortOrder: group.sortOrder,
      tiers: sortTiersCheapestFirst(tiers.filter((tier) => tier.groupId === group.id)),
    }))
    .filter((group) => group.tiers.length > 0)
}

/** Adds the entry-window note to each ticket type that has one, in the venue's time zone. */
function withEntryNotes(event: PublicEvent, rules: Map<string, TypeScanRule>): PublicEvent {
  if (rules.size === 0) return event
  const zone = event.venue.timezone || 'America/Chicago'
  const add = (tier: PublicTier): PublicTier => {
    const rule = rules.get(tier.id)
    return rule ? { ...tier, entryNote: customerValidNote(rule, zone) || null, entryLabel: customerValidLabel(rule, zone) || null } : tier
  }
  return { ...event, tiers: event.tiers.map(add), groups: event.groups.map((group) => ({ ...group, tiers: group.tiers.map(add) })) }
}

/** A "limit per person" also caps how many one order can pick, so the sheet never offers more than they may buy. */
function withPersonCap<E extends { ticketTypes: { id: string; maxPerOrder: number }[] }>(event: E, limits: Map<string, number>): E {
  if (limits.size === 0) return event
  return {
    ...event,
    ticketTypes: event.ticketTypes.map((tier) => {
      const limit = limits.get(tier.id)
      return limit ? { ...tier, maxPerOrder: Math.min(tier.maxPerOrder, limit) } : tier
    }),
  }
}

async function _listPublicEvents(now: Date): Promise<Timed<PublicEvent[]>> {
  const prisma = getPrisma()
  const events = await prisma.event.findMany({
    where: { ...publicEventWhere, ...notRecurring },
    include: { venue: true, ticketTypes: true, ticketGroups: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }, performers: { orderBy: { sortOrder: 'asc' } } },
    orderBy: { startsAt: 'asc' },
  })
  const [holds] = await Promise.all([
    prisma.inventoryHold.groupBy({
      by: ['ticketTypeId'],
      where: { status: 'active', ticketType: { event: publicEventWhere } },
      _sum: { admissions: true },
    }),
    Promise.all(events.map((event) => sweepEvent(event.id))),
  ])
  const heldByTier = new Map(holds.map((row) => [row.ticketTypeId, row._sum.admissions ?? 0]))
  const allTierIds = events.flatMap((event) => event.ticketTypes.map((tier) => tier.id))
  const [limits, rules, autoIds] = await Promise.all([loadPerPersonLimits(prisma, allTierIds), loadTypeScanRules(prisma, allTierIds), loadAutoReleaseIds(prisma, allTierIds)])
  const [hosts, extra] = await Promise.all([loadEventHosts(events.map((event) => event.id)), loadEventDestinations(events.map((event) => event.id))])
  const value = events.map((event) => {
    const h = hosts.get(event.id) ?? NO_HOSTS
    return { ...withEntryNotes(toPublicEvent(withPersonCap(withReleases(event, autoIds, now), limits), heldByTier, now), rules), hosts: h, sites: eventSites(h, extra.get(event.id)) }
  })
  return { value, changesAt: nextChangeAt(events.flatMap((event) => event.ticketTypes), autoIds, now) }
}

const _listPublicEventsCached = unstable_cache(
  () => _listPublicEvents(new Date()),
  ['public-events-v2'],
  { revalidate: 30, tags: ['public-events'] },
)

export async function listPublicEvents(now?: Date): Promise<PublicEvent[]> {
  if (now) return (await _listPublicEvents(now)).value
  return freshAt(await _listPublicEventsCached(), () => _listPublicEvents(new Date()))
}

async function loadEventBySlug(
  where: { slug: string; status?: 'published'; confirmation?: 'founder_confirmed' },
  now: Date,
): Promise<Timed<PublicEvent | null>> {
  const prisma = getPrisma()
  const event = await prisma.event.findFirst({
    where,
    include: { venue: true, ticketTypes: true, ticketGroups: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }, performers: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!event) return { value: null, changesAt: null }
  // Run sweep and holds query in parallel — sweep cleans up expired holds,
  // slight staleness on the first load is fine since the purchase flow re-validates
  const [holds] = await Promise.all([
    prisma.inventoryHold.groupBy({
      by: ['ticketTypeId'],
      where: { status: 'active', ticketType: { eventId: event.id } },
      _sum: { admissions: true },
    }),
    sweepEvent(event.id),
  ])
  const heldByTier = new Map(holds.map((row) => [row.ticketTypeId, row._sum.admissions ?? 0]))
  const tierIds = event.ticketTypes.map((tier) => tier.id)
  const [limits, rules, autoIds] = await Promise.all([loadPerPersonLimits(prisma, tierIds), loadTypeScanRules(prisma, tierIds), loadAutoReleaseIds(prisma, tierIds)])
  const [hosts, extra] = await Promise.all([loadOneEventHosts(event.id), loadEventDestinations([event.id])])
  const value = { ...withEntryNotes(toPublicEvent(withPersonCap(withReleases(event, autoIds, now), limits), heldByTier, now), rules), hosts, sites: eventSites(hosts, extra.get(event.id)) }
  return { value, changesAt: nextChangeAt(event.ticketTypes, autoIds, now) }
}

const _getPublicEventBySlugCached = unstable_cache(
  (slug: string) => loadEventBySlug({ slug, ...publicEventWhere }, new Date()),
  ['public-event-by-slug-v2'],
  { revalidate: 30, tags: ['public-event-by-slug'] },
)

export async function getPublicEventBySlug(slug: string, now?: Date): Promise<PublicEvent | null> {
  const load = (at: Date) => loadEventBySlug({ slug, ...publicEventWhere }, at)
  return now ? (await load(now)).value : freshAt(await _getPublicEventBySlugCached(slug), () => load(new Date()))
}

/** Any status, including drafts. Call only after an admin session check. */
export async function getPreviewEventBySlug(slug: string, now = new Date()): Promise<PublicEvent | null> {
  return (await loadEventBySlug({ slug }, now)).value
}

function accessCodesMatch(stored: string, given: string): boolean {
  const left = Buffer.from(stored.trim().toLowerCase())
  const right = Buffer.from(given.trim().toLowerCase())
  if (left.length === 0 || left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}

/** Tiers with visibility access_code whose code matches. Hidden tiers stay hidden. */
export async function unlockAccessTiers(slug: string, code: string, now = new Date()): Promise<PublicTier[]> {
  const given = code.trim()
  if (!given || given.length > 64) return []
  const prisma = getPrisma()
  const event = await prisma.event.findFirst({
    where: { slug, ...publicEventWhere },
    include: { venue: true, ticketTypes: true },
  })
  if (!event) return []
  const matched = event.ticketTypes.filter((tier) => (
    tier.visibility === 'access_code' && !!tier.accessCode && accessCodesMatch(tier.accessCode, given)
  ))
  if (matched.length === 0) return []
  const holds = await prisma.inventoryHold.groupBy({
    by: ['ticketTypeId'],
    where: { status: 'active', ticketTypeId: { in: matched.map((tier) => tier.id) } },
    _sum: { admissions: true },
  })
  const heldByTier = new Map(holds.map((row) => [row.ticketTypeId, row._sum.admissions ?? 0]))
  return matched
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((tier) => presentTier(tier, heldByTier.get(tier.id) ?? 0, EVENT_TIME_ZONE, now))
    .filter((tier): tier is PublicTier => tier !== null)
}
