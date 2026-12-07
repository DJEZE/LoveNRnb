import { getPrisma } from '@/lib/tickets/db'
import {
  aggregateCustomers,
  filterCustomers,
  sortCustomers,
  type Customer,
  type CustomerOrder,
} from '@/lib/tickets/customers'
import type { BuyerGender } from '@/lib/tickets/buyer'

export type CustomerQuery = {
  q: string
  eventId: string
  sort: 'spend_asc' | 'spend_desc'
}

export function readCustomerQuery(url: URL): CustomerQuery {
  const sort = url.searchParams.get('sort') === 'spend_asc' ? 'spend_asc' : 'spend_desc'
  return {
    q: url.searchParams.get('q')?.slice(0, 200) ?? '',
    eventId: url.searchParams.get('eventId')?.slice(0, 80) ?? '',
    sort,
  }
}

export type CustomerProfile = {
  email: string
  birthday: Date | null
  instagram: string | null
  tiktok: string | null
}

export async function loadCustomers(query: CustomerQuery): Promise<{
  customers: (Customer & { birthday: Date | null; instagram: string | null; tiktok: string | null })[]
  events: { id: string; name: string }[]
}> {
  const prisma = getPrisma()
  const [orders, profiles] = await Promise.all([
    prisma.order.findMany({
      where: {
        status: { in: ['paid', 'partially_refunded', 'refunded'] },
        ...(query.eventId ? { eventId: query.eventId } : {}),
      },
      include: {
        refunds: { select: { amountCents: true } },
        items: { select: { ticketType: { select: { kind: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.customer.findMany({
      select: { email: true, birthday: true, instagram: true, tiktok: true },
    }),
  ])

  const profileMap = new Map<string, CustomerProfile>()
  for (const p of profiles) profileMap.set(p.email.toLowerCase(), p)

  const rows: CustomerOrder[] = orders.map((order) => ({
    email: order.email,
    name: order.name,
    phone: order.phone,
    buyerFirstName: order.buyerFirstName,
    buyerLastName: order.buyerLastName,
    buyerPhone: order.buyerPhone,
    buyerGender: order.buyerGender as BuyerGender | null,
    status: order.status,
    totalCents: order.totalCents,
    refundedCents: order.refunds.reduce((sum, refund) => sum + refund.amountCents, 0),
    paidAt: order.paidAt,
    createdAt: order.createdAt,
    kinds: order.items.map((item) => item.ticketType.kind),
  }))

  const base = sortCustomers(filterCustomers(aggregateCustomers(rows), query.q), query.sort)
  const customers = base.map((c) => {
    const profile = profileMap.get(c.email.toLowerCase())
    return {
      ...c,
      birthday: profile?.birthday ?? null,
      instagram: profile?.instagram ?? null,
      tiktok: profile?.tiktok ?? null,
    }
  })

  const events = await prisma.event.findMany({
    where: { orders: { some: { status: { in: ['paid', 'partially_refunded', 'refunded'] } } } },
    select: { id: true, name: true },
    orderBy: { startsAt: 'desc' },
  })
  return { customers, events }
}
