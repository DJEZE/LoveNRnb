import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache'
import { TABLE_GUESTS } from './bundle'
import { GUESTLIST_PAGE, type GuestlistPerson, type PublicGuestlist } from './guestlist-view'
import { usableExternalUrl } from './posh'
import { getPrisma } from './db'

export { GUESTLIST_PAGE }
export type { GuestlistPerson, PublicGuestlist }

const MAX_OFFSET = 5000

const GOING_TICKETS = ['issued', 'checked_in'] as const
const GOING_ORDERS = ['paid', 'partially_refunded'] as const

/**
 * Under 10 is the exact number. 10 and up is the exact number plus '+'.
 * 589 becomes '589+'. Invalid or negative input becomes '0'.
 */
export function guestlistDisplayCount(count: number): string {
  if (!Number.isInteger(count) || count < 0) return '0'
  if (count < 10) return String(count)
  return `${count}+`
}

/** One issued ticket is one guest. A VIP table ticket is six guests, same as the buyer fee. */
export function guestsOnTicket(isTable: boolean): number {
  return isTable ? TABLE_GUESTS : 1
}

/** First name and last initial. A one-word name stays as it is. Emails are dropped. */
export function publicGuestName(fullName: string): string | null {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return null
  if (parts.some((part) => part.includes('@'))) return null
  const first = parts[0]
  if (first.length > 40 || !/^[\p{L}]/u.test(first)) return null
  if (parts.length === 1) return first
  const initial = [...parts[parts.length - 1]].find((char) => /\p{L}/u.test(char))
  if (!initial) return first
  return `${first} ${initial.toUpperCase()}.`
}

export function publicGuestImage(value: string | null | undefined): string | null {
  const url = usableExternalUrl(value)
  if (!url || !url.startsWith('https://') || url.length > 500 || url.includes('@')) return null
  return url
}

export function guestlistOffset(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_OFFSET) return 0
  return parsed
}

type LinkedFan = {
  id: string
  name: string
  imageUrl: string | null
  showOnGuestlist: boolean
  clerkUserId: string | null
}

type GoingTicket = {
  ownerEmail: string
  ticketType: { isTable: boolean }
  order: {
    email: string
    customerId: string | null
    clerkUserId: string | null
  }
}

/**
 * Going count is every valid ticket: paid or free (a free order is paid at $0),
 * including checked-in tickets. Refunded, void, and cancelled orders are left out.
 * A table ticket counts as six guests.
 * The list is only fans whose order is linked to their account (signed in or claimed)
 * and who still hold that ticket and have not opted out.
 */
export function buildGuestlist(
  tickets: readonly GoingTicket[],
  fans: readonly LinkedFan[],
  offset: number,
): PublicGuestlist {
  const byId = new Map(fans.map((fan) => [fan.id, fan]))
  const byClerk = new Map(
    fans.flatMap((fan) => (fan.clerkUserId ? [[fan.clerkUserId, fan] as const] : [])),
  )
  let count = 0
  const listed = new Map<string, GuestlistPerson>()
  for (const ticket of tickets) {
    count += guestsOnTicket(ticket.ticketType.isTable)
    const fan = holder(ticket, byId, byClerk)
    if (!fan || !fan.showOnGuestlist || listed.has(fan.id)) continue
    const name = publicGuestName(fan.name)
    if (!name) continue
    listed.set(fan.id, { name, imageUrl: publicGuestImage(fan.imageUrl) })
  }
  const people = [...listed.values()].sort((a, b) => a.name.localeCompare(b.name))
  const start = guestlistOffset(offset)
  const page = people.slice(start, start + GUESTLIST_PAGE)
  return {
    count,
    displayCount: guestlistDisplayCount(count),
    people: page,
    more: Math.max(0, people.length - start - page.length),
  }
}

function holder(
  ticket: GoingTicket,
  byId: Map<string, LinkedFan>,
  byClerk: Map<string, LinkedFan>,
): LinkedFan | null {
  if (!sameEmail(ticket.ownerEmail, ticket.order.email)) return null
  if (ticket.order.customerId) {
    const fan = byId.get(ticket.order.customerId)
    if (fan) return fan
  }
  if (ticket.order.clerkUserId) return byClerk.get(ticket.order.clerkUserId) ?? null
  return null
}

function sameEmail(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase()
}

export async function loadPublicGuestlist(slug: string, offset = 0): Promise<PublicGuestlist | null> {
  const prisma = getPrisma()
  const event = await prisma.event.findFirst({
    where: { slug, status: 'published', confirmation: 'founder_confirmed' },
    select: { id: true, showGuestlist: true },
  })
  if (!event || !event.showGuestlist) return null

  const tickets = await prisma.ticket.findMany({
    where: {
      eventId: event.id,
      status: { in: [...GOING_TICKETS] },
      order: { status: { in: [...GOING_ORDERS] } },
    },
    select: {
      ownerEmail: true,
      ticketType: { select: { isTable: true } },
      order: { select: { email: true, customerId: true, clerkUserId: true } },
    },
  })
  const customerIds = [...new Set(tickets.flatMap((ticket) => ticket.order.customerId ? [ticket.order.customerId] : []))]
  const clerkIds = [...new Set(tickets.flatMap((ticket) => ticket.order.clerkUserId ? [ticket.order.clerkUserId] : []))]
  const or = [
    ...(customerIds.length > 0 ? [{ id: { in: customerIds } }] : []),
    ...(clerkIds.length > 0 ? [{ clerkUserId: { in: clerkIds } }] : []),
  ]
  const fans = or.length === 0
    ? []
    : await prisma.customer.findMany({
      where: { deletedAt: null, OR: or },
      select: {
        id: true,
        name: true,
        imageUrl: true,
        showOnGuestlist: true,
        clerkUserId: true,
      },
    })
  return buildGuestlist(tickets, fans, offset)
}

const GUESTLIST_CACHE_TAG = 'event-guestlist'

const cachedFirstPage = unstable_cache(
  (slug: string) => loadPublicGuestlist(slug, 0),
  [GUESTLIST_CACHE_TAG],
  { revalidate: 30, tags: [GUESTLIST_CACHE_TAG] },
)

/** First page, cached with the public event page. Later pages are read fresh. */
export function getPublicGuestlist(slug: string, offset = 0): Promise<PublicGuestlist | null> {
  if (offset > 0) return loadPublicGuestlist(slug, offset)
  return cachedFirstPage(slug)
}

/** Events where this fan still holds a going ticket, so a photo change can refresh those pages. */
export async function guestlistSlugsForCustomer(customerId: string, clerkUserId: string | null): Promise<string[]> {
  const tickets = await getPrisma().ticket.findMany({
    where: {
      status: { in: [...GOING_TICKETS] },
      order: {
        status: { in: [...GOING_ORDERS] },
        OR: [
          { customerId },
          ...(clerkUserId ? [{ clerkUserId }] : []),
        ],
      },
    },
    select: { event: { select: { slug: true } } },
  })
  return [...new Set(tickets.map((ticket) => ticket.event.slug))]
}

/** Drop the short guestlist cache and the pages for these events. Safe to call outside a request. */
export function bustGuestlistCache(slugs: readonly string[]): void {
  const paths = [...new Set(slugs.filter(Boolean))]
  if (paths.length === 0) return
  try {
    revalidateTag(GUESTLIST_CACHE_TAG)
  } catch (error) {
    logCacheBust(error)
  }
  for (const slug of paths) {
    try {
      revalidatePath(`/e/${slug}`)
      revalidatePath(`/api/events/${slug}/guestlist`)
    } catch (error) {
      logCacheBust(error)
    }
  }
}

function logCacheBust(error: unknown) {
  if (!process.env.NEXT_RUNTIME) return
  console.error(JSON.stringify({
    level: 'error',
    msg: 'guestlist_cache_bust_failed',
    error: error instanceof Error ? error.message : 'cache bust failed',
  }))
}

/** The public JSON. No ids, emails, or phone numbers. */
export function publicGuestlistBody(guestlist: PublicGuestlist): {
  count: number
  displayCount: string
  people: GuestlistPerson[]
} {
  return {
    count: guestlist.count,
    displayCount: guestlist.displayCount,
    people: guestlist.people.map((person) => ({ name: person.name, imageUrl: person.imageUrl })),
  }
}
