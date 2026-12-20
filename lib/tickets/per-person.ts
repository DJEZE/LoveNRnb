import { Prisma, type PrismaClient } from '@prisma/client'

type Db = PrismaClient | Prisma.TransactionClient

/**
 * "Limit per person" for a ticket type (ticket_types.max_per_person). Read and written with raw SQL so the
 * rest of the site cannot break if the column has not been added yet: without it there is simply no limit.
 */
export async function loadPerPersonLimits(db: Db, ticketTypeIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  if (ticketTypeIds.length === 0) return out
  try {
    const rows = await db.$queryRaw<{ id: string; max_per_person: number | null }[]>(Prisma.sql`
      SELECT id, max_per_person FROM ticket_types WHERE id IN (${Prisma.join(ticketTypeIds)}) AND max_per_person IS NOT NULL`)
    for (const row of rows) if (row.max_per_person && row.max_per_person > 0) out.set(row.id, row.max_per_person)
  } catch {
    // Column not created yet.
  }
  return out
}

export async function savePerPersonLimit(db: Db, ticketTypeId: string, limit: number | null): Promise<void> {
  await db.$executeRaw(Prisma.sql`UPDATE ticket_types SET max_per_person = ${limit} WHERE id = ${ticketTypeId}`)
}

/** Parses the admin field. Blank means no limit. */
export function parsePerPersonLimit(value: unknown): { ok: true; limit: number | null } | { ok: false } {
  if (value === null || value === undefined || value === '') return { ok: true, limit: null }
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isInteger(n) || n < 1 || n > 100) return { ok: false }
  return { ok: true, limit: n }
}

/**
 * One person = one inbox. "Jo.Smith+1@gmail.com" and "josmith@gmail.com" are the same person, so a free
 * ticket cannot be claimed again by adding a plus tag or dots to a Gmail address.
 */
export function personKey(email: string): string {
  const [rawLocal = '', rawDomain = ''] = email.trim().toLowerCase().split('@')
  const domain = rawDomain === 'googlemail.com' ? 'gmail.com' : rawDomain
  let local = rawLocal.replace(/\+.*$/, '')
  if (domain === 'gmail.com') local = local.replace(/\./g, '')
  return `${local}@${domain}`
}

export function samePerson(a: { email?: string | null; clerkUserId?: string | null }, b: { email?: string | null; clerkUserId?: string | null }): boolean {
  if (a.clerkUserId && b.clerkUserId && a.clerkUserId === b.clerkUserId) return true
  return Boolean(a.email && b.email && personKey(a.email) === personKey(b.email))
}

export function perPersonMessage(name: string, limit: number): string {
  return limit === 1
    ? `Limit 1 per person for ${name}. You already have one.`
    : `Limit ${limit} per person for ${name}. You have reached it.`
}

/**
 * Counts what this person already bought (paid orders) or is holding right now for the ticket type, across
 * all their orders, and checks the new quantity fits. Returns an error message, or null when it is fine.
 * Run inside the ticket type's lock so two taps at once cannot both get through.
 */
export async function perPersonLimitError(
  db: Db,
  input: {
    ticketTypeId: string
    ticketName: string
    limit: number
    quantity: number
    email: string
    clerkUserId?: string | null
    ownHoldKey: string
    now: Date
  },
): Promise<string | null> {
  const person = { email: input.email, clerkUserId: input.clerkUserId ?? null }
  const key = personKey(input.email)
  const [local, domain] = key.split('@')
  const isGmail = domain === 'gmail.com'
  const emailFilters: Prisma.OrderWhereInput[] = [
    isGmail
      ? { OR: [{ email: { endsWith: '@gmail.com', mode: 'insensitive' } }, { email: { endsWith: '@googlemail.com', mode: 'insensitive' } }] }
      : { email: { startsWith: local, mode: 'insensitive' } },
  ]
  if (input.clerkUserId) emailFilters.push({ clerkUserId: input.clerkUserId })

  const bought = await db.orderItem.findMany({
    where: {
      ticketTypeId: input.ticketTypeId,
      order: { status: { in: ['paid', 'partially_refunded', 'disputed'] }, OR: emailFilters },
    },
    select: { quantity: true, order: { select: { email: true, clerkUserId: true } } },
  })
  let used = bought.filter((row) => samePerson(row.order, person)).reduce((sum, row) => sum + row.quantity, 0)

  const holding = await db.inventoryHold.findMany({
    where: {
      ticketTypeId: input.ticketTypeId,
      status: 'active',
      graceUntil: { gt: input.now },
      idempotencyKey: { not: input.ownHoldKey },
      buyerEmail: isGmail
        ? { endsWith: 'mail.com', mode: 'insensitive' }
        : { startsWith: local, mode: 'insensitive' },
    },
    select: { quantity: true, buyerEmail: true },
  })
  used += holding.filter((row) => samePerson({ email: row.buyerEmail }, person)).reduce((sum, row) => sum + row.quantity, 0)

  return used + input.quantity > input.limit ? perPersonMessage(input.ticketName, input.limit) : null
}
