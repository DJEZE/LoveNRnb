import { publicVisible } from './visibility'
import { GENDER_LABELS, type BuyerGender } from './buyer'

export type CustomerOrder = {
  email: string
  name: string
  phone: string | null
  buyerFirstName: string | null
  buyerLastName: string | null
  buyerPhone: string | null
  buyerGender: BuyerGender | null
  status: string
  totalCents: number
  refundedCents: number
  paidAt: Date | null
  createdAt: Date
  kinds: string[]
}

export type Customer = {
  email: string
  firstName: string
  lastName: string
  phone: string
  gender: BuyerGender | null
  totalSpendCents: number
  orderCount: number
  lastOrderAt: Date
}

function when(order: CustomerOrder): number {
  return (order.paidAt ?? order.createdAt).getTime()
}

export function isFullyRefunded(order: CustomerOrder): boolean {
  if (order.status === 'refunded') return true
  return order.refundedCents > 0 && order.refundedCents >= order.totalCents
}

function spendOf(order: CustomerOrder): number {
  const privateOrder = order.kinds.length > 0 && order.kinds.every((kind) => !publicVisible(kind))
  if (privateOrder) return 0
  return Math.max(0, order.totalCents - Math.max(0, order.refundedCents))
}

function contactFrom(order: CustomerOrder): { firstName: string; lastName: string } {
  const firstName = order.buyerFirstName?.trim() ?? ''
  const lastName = order.buyerLastName?.trim() ?? ''
  if (firstName || lastName) return { firstName, lastName }
  const parts = order.name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0], lastName: '' }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') }
}

export function aggregateCustomers(orders: CustomerOrder[]): Customer[] {
  const included = orders.filter((order) => !isFullyRefunded(order) && order.email.trim())
  const groups = new Map<string, CustomerOrder[]>()
  for (const order of included) {
    const email = order.email.trim().toLowerCase()
    const list = groups.get(email) ?? []
    list.push(order)
    groups.set(email, list)
  }

  const customers: Customer[] = []
  for (const [email, list] of Array.from(groups.entries())) {
    const newestFirst = [...list].sort((a, b) => when(b) - when(a))
    const named = newestFirst.find((order) => {
      const contact = contactFrom(order)
      return contact.firstName || contact.lastName
    })
    const contact = contactFrom(named ?? newestFirst[0])
    const phoneOrder = newestFirst.find((order) => (order.buyerPhone ?? order.phone ?? '').trim())
    const genderOrder = newestFirst.find((order) => order.buyerGender)
    customers.push({
      email,
      firstName: contact.firstName,
      lastName: contact.lastName,
      phone: (phoneOrder?.buyerPhone ?? phoneOrder?.phone ?? '').trim(),
      gender: genderOrder?.buyerGender ?? null,
      totalSpendCents: list.reduce((sum, order) => sum + spendOf(order), 0),
      orderCount: list.length,
      lastOrderAt: new Date(Math.max(...list.map(when))),
    })
  }
  return customers
}

export function filterCustomers(customers: Customer[], query: string): Customer[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return customers
  const digits = needle.replace(/\D/g, '')
  return customers.filter((customer) => {
    const name = `${customer.firstName} ${customer.lastName}`.trim().toLowerCase()
    const phone = customer.phone.toLowerCase()
    const phoneDigits = customer.phone.replace(/\D/g, '')
    return name.includes(needle)
      || customer.email.includes(needle)
      || phone.includes(needle)
      || (digits.length > 0 && phoneDigits.includes(digits))
  })
}

export function sortCustomers(customers: Customer[], sort: 'spend_asc' | 'spend_desc'): Customer[] {
  const direction = sort === 'spend_asc' ? 1 : -1
  return [...customers].sort((a, b) => {
    const spend = (a.totalSpendCents - b.totalSpendCents) * direction
    if (spend !== 0) return spend
    return a.email.localeCompare(b.email)
  })
}

function csvCell(value: string): string {
  let text = value
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  if (/[",\n\r]/.test(text) || text.startsWith("'")) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

export function customersToCsv(customers: Customer[]): string {
  const header = ['First name', 'Last name', 'Phone', 'Email', 'Gender', 'Total spend', 'Orders', 'Last order']
  const lines = [header.join(',')]
  for (const customer of customers) {
    const row = [
      customer.firstName,
      customer.lastName,
      customer.phone,
      customer.email,
      customer.gender ? GENDER_LABELS[customer.gender] : '',
      (customer.totalSpendCents / 100).toFixed(2),
      String(customer.orderCount),
      customer.lastOrderAt.toISOString(),
    ]
    lines.push(row.map(csvCell).join(','))
  }
  return `${lines.join('\n')}\n`
}
