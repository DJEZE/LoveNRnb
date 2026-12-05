import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import {
  DOOR_ORDER_STATUSES,
  toDoorOrder,
  type DoorOrderView,
  type DoorSort,
  type DoorTab,
} from '@/lib/admin/door-list'

export function doorOrdersWhere(eventId: string, tab: DoorTab, query: string): Prisma.OrderWhereInput {
  const needle = query.trim()
  const filters: Prisma.OrderWhereInput[] = [
    { eventId },
    { status: { in: [...DOOR_ORDER_STATUSES] } },
  ]
  if (tab === 'scanned') {
    filters.push({ tickets: { some: { status: 'checked_in' } } })
  } else {
    filters.push({ tickets: { some: {} } })
    filters.push({ tickets: { none: { status: 'checked_in' } } })
  }
  if (needle) {
    filters.push({
      OR: [
        { name: { contains: needle, mode: 'insensitive' } },
        { email: { contains: needle, mode: 'insensitive' } },
        { phone: { contains: needle, mode: 'insensitive' } },
        { buyerPhone: { contains: needle, mode: 'insensitive' } },
        { publicNumber: { contains: needle, mode: 'insensitive' } },
      ],
    })
  }
  return { AND: filters }
}

function doorOrderBy(sort: DoorSort): Prisma.OrderOrderByWithRelationInput[] {
  if (sort === 'name') return [{ name: 'asc' }, { id: 'asc' }]
  if (sort === 'oldest') return [{ createdAt: 'asc' }, { id: 'asc' }]
  return [{ createdAt: 'desc' }, { id: 'desc' }]
}

export async function listDoorOrders(input: {
  eventId: string
  tab: DoorTab
  query: string
  sort: DoorSort
  limit: number
  offset: number
}): Promise<{
  event: { id: string; name: string; timeZone: string; venueName: string }
  orders: DoorOrderView[]
  hasMore: boolean
} | null> {
  const prisma = getPrisma()
  const event = await prisma.event.findUnique({
    where: { id: input.eventId },
    select: { id: true, name: true, venue: { select: { timezone: true, name: true } } },
  })
  if (!event) return null

  // One orders query. Tickets and ticket types come back through include (IN-list), not per row.
  const rows = await prisma.order.findMany({
    where: doorOrdersWhere(input.eventId, input.tab, input.query),
    include: {
      tickets: {
        orderBy: { issuedAt: 'asc' },
        include: { ticketType: { select: { name: true, kind: true } } },
      },
    },
    orderBy: doorOrderBy(input.sort),
    skip: input.offset,
    take: input.limit + 1,
  })
  const hasMore = rows.length > input.limit
  return {
    event: {
      id: event.id,
      name: event.name,
      timeZone: event.venue.timezone,
      venueName: event.venue.name,
    },
    orders: rows.slice(0, input.limit).map(toDoorOrder),
    hasMore,
  }
}
