// Door list rules. No database access here so the phone UI can share the types.

import type { BuyerGender } from '@/lib/tickets/buyer'

export const DOOR_PAGE_SIZE = 40
export const DOOR_MAX_LIMIT = 200
export const DOOR_REFRESH_MS = 10_000

/** Paid orders still valid at the door. Refunded and cancelled are left off the list. */
export const DOOR_ORDER_STATUSES = ['paid', 'partially_refunded', 'disputed'] as const

export type DoorTab = 'scanned' | 'not_scanned'
export type DoorSort = 'newest' | 'oldest' | 'name'
export type DoorTicketState = 'scanned' | 'not_scanned' | 'refunded' | 'void' | 'transferred'

export type DoorTicketView = {
  id: string
  ownerName: string
  ownerPhone: string | null
  typeName: string
  comp: boolean
  state: DoorTicketState
  checkedInAt: string | null
}

export type DoorOrderView = {
  id: string
  publicNumber: string
  name: string
  email: string
  phone: string | null
  gender: BuyerGender | null
  createdAt: string
  ticketCount: number
  scannedCount: number
  latestScanAt: string | null
  comp: boolean
  typeLabel: string
  tickets: DoorTicketView[]
}

export type DoorOrderRecord = {
  id: string
  publicNumber: string
  name: string
  email: string
  phone?: string | null
  buyerPhone?: string | null
  buyerGender?: BuyerGender | null
  status: string
  createdAt: Date
  tickets: {
    id: string
    ownerName: string
    ownerPhone?: string | null
    status: string
    checkedInAt: Date | null
    ticketType: { name: string; kind: string }
  }[]
}

const STATUS_SET = new Set<string>(DOOR_ORDER_STATUSES)

export function parseDoorTab(value: string | null): DoorTab {
  return value === 'not_scanned' ? 'not_scanned' : 'scanned'
}

export function parseDoorSort(value: string | null): DoorSort {
  if (value === 'oldest' || value === 'name') return value
  return 'newest'
}

export function parseDoorLimit(value: string | null): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) return DOOR_PAGE_SIZE
  return Math.min(parsed, DOOR_MAX_LIMIT)
}

export function parseDoorOffset(value: string | null): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0) return 0
  return Math.min(parsed, 10_000)
}

export function doorBucket(order: {
  status: string
  tickets: { status: string }[]
}): 'scanned' | 'not_scanned' | 'excluded' {
  if (!STATUS_SET.has(order.status) || order.tickets.length === 0) return 'excluded'
  return order.tickets.some((ticket) => ticket.status === 'checked_in') ? 'scanned' : 'not_scanned'
}

export function scannedCounts(tickets: { status: string }[]): { scanned: number; total: number } {
  return {
    scanned: tickets.filter((ticket) => ticket.status === 'checked_in').length,
    total: tickets.length,
  }
}

export function matchesDoorSearch(
  order: { name: string; email: string; publicNumber: string; phone?: string | null },
  query: string,
): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return (
    order.name.toLowerCase().includes(needle)
    || order.email.toLowerCase().includes(needle)
    || order.publicNumber.toLowerCase().includes(needle)
    || (order.phone ?? '').toLowerCase().includes(needle)
  )
}

function ticketState(status: string): DoorTicketState {
  if (status === 'checked_in') return 'scanned'
  if (status === 'refunded') return 'refunded'
  if (status === 'void') return 'void'
  if (status === 'transferred') return 'transferred'
  return 'not_scanned'
}

export function toDoorOrder(order: DoorOrderRecord): DoorOrderView {
  const tickets: DoorTicketView[] = order.tickets.map((ticket) => ({
    id: ticket.id,
    ownerName: ticket.ownerName,
    ownerPhone: ticket.ownerPhone?.trim() || null,
    typeName: ticket.ticketType.name,
    comp: ticket.ticketType.kind === 'comp',
    state: ticketState(ticket.status),
    checkedInAt: ticket.checkedInAt ? ticket.checkedInAt.toISOString() : null,
  }))
  const groups = new Map<string, number>()
  let latestScanAt: string | null = null
  for (const ticket of tickets) {
    groups.set(ticket.typeName, (groups.get(ticket.typeName) ?? 0) + 1)
    if (ticket.state === 'scanned' && ticket.checkedInAt && (latestScanAt === null || ticket.checkedInAt > latestScanAt)) {
      latestScanAt = ticket.checkedInAt
    }
  }
  const typeLabel = Array.from(groups.entries()).map(([name, count]) => `${count}× ${name}`).join(', ')
  return {
    id: order.id,
    publicNumber: order.publicNumber,
    name: order.name,
    email: order.email,
    phone: (order.buyerPhone ?? order.phone)?.trim() || null,
    gender: order.buyerGender ?? null,
    createdAt: order.createdAt.toISOString(),
    ticketCount: tickets.length,
    scannedCount: tickets.filter((ticket) => ticket.state === 'scanned').length,
    latestScanAt,
    comp: tickets.some((ticket) => ticket.comp),
    typeLabel,
    tickets,
  }
}
