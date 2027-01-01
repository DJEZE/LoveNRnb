import { Prisma, type PrismaClient } from '@prisma/client'
import { shownVisibility } from './visibility'

type Db = PrismaClient | Prisma.TransactionClient

/**
 * Ticket types an admin opted in to show by themselves at scheduledReleaseAt (ticket_types.auto_release).
 * Raw SQL, so the site keeps working if the column has not been added yet: nothing is opted in, so hidden
 * tickets stay hidden. Never call it inside a transaction, where a missing column would abort the rest.
 */
export async function loadAutoReleaseIds(db: PrismaClient, ticketTypeIds: string[]): Promise<Set<string>> {
  if (ticketTypeIds.length === 0) return new Set()
  try {
    const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT id FROM ticket_types WHERE id IN (${Prisma.join(ticketTypeIds)}) AND auto_release = true`)
    return new Set(rows.map((row) => row.id))
  } catch (error) {
    if (!columnMissing(error)) console.error(JSON.stringify({ level: 'error', msg: 'auto_release_unavailable' }))
    return new Set()
  }
}

/** Turning it off is a no-op when the column does not exist. Any other failure is thrown, so a ticket is never reported hidden while it still shows. */
export async function saveAutoRelease(db: Db, ticketTypeId: string, on: boolean): Promise<void> {
  try {
    await db.$executeRaw(Prisma.sql`UPDATE ticket_types SET auto_release = ${on} WHERE id = ${ticketTypeId}`)
  } catch (error) {
    if (on || !columnMissing(error)) throw error
  }
}

function columnMissing(error: unknown): boolean {
  return error instanceof Error && /42703|auto_release.*does not exist/.test(error.message)
}

type CatalogTier = Parameters<typeof shownVisibility>[0] & { id: string; saleStartsAt: Date | null; saleEndsAt: Date | null }

/** Applies released tickets to a catalog event, so every page, price and button downstream treats them as public. */
export function withReleases<E extends { ticketTypes: CatalogTier[] }>(event: E, autoIds: Set<string>, now: Date): E {
  if (autoIds.size === 0) return event
  return { ...event, ticketTypes: event.ticketTypes.map((tier) => ({ ...tier, visibility: shownVisibility(tier, autoIds.has(tier.id), now) })) }
}

/** The next moment any of these tickets is released, goes on sale or stops selling. A cached catalog is out of date from then on. */
export function nextChangeAt(tiers: CatalogTier[], autoIds: Set<string>, now: Date): number | null {
  const times = tiers.flatMap((tier) => {
    const auto = autoIds.has(tier.id)
    if (tier.visibility === 'hidden' && !auto) return []
    return [auto ? tier.scheduledReleaseAt : null, tier.saleStartsAt, tier.saleEndsAt]
  }).flatMap((value) => (value ? [new Date(value).getTime()] : [])).filter((time) => time > now.getTime())
  return times.length ? Math.min(...times) : null
}

export type Timed<T> = { value: T; changesAt: number | null }

/** The cached copy, unless a ticket was due to change since it was made. Then it is loaded again. */
export async function freshAt<T>(cached: Timed<T>, load: () => Promise<Timed<T>>, now = Date.now()): Promise<T> {
  if (cached.changesAt === null || now < cached.changesAt) return cached.value
  return (await load()).value
}

/** Events with a ticket released in the last few minutes, whose saved pages need to be rebuilt. */
export async function recentlyReleasedSlugs(db: PrismaClient, now: Date, windowMs: number): Promise<string[]> {
  const tiers = await db.ticketType.findMany({
    where: { visibility: 'hidden', isActive: true, scheduledReleaseAt: { gt: new Date(now.getTime() - windowMs), lte: now } },
    include: { event: { select: { slug: true } } },
  })
  const auto = await loadAutoReleaseIds(db, tiers.map((tier) => tier.id))
  return [...new Set(tiers.filter((tier) => shownVisibility(tier, auto.has(tier.id), now) === 'public').map((tier) => tier.event.slug))]
}
