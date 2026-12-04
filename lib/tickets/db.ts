import { Prisma, PrismaClient } from '@prisma/client'
import { requireEnv } from './config'

const globalForPrisma = globalThis as unknown as { ticketPrisma?: PrismaClient }

export function getPrisma(): PrismaClient {
  requireEnv('DATABASE_URL')
  requireEnv('DIRECT_URL')
  if (!globalForPrisma.ticketPrisma) {
    globalForPrisma.ticketPrisma = new PrismaClient({
      log: ['error'],
    })
  }
  return globalForPrisma.ticketPrisma
}

export type Tx = Prisma.TransactionClient

export function isUniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === 'P2002'
}

export function isCapViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes('ticket_types_sold_within_cap') || message.includes('23514')
}

export async function bumpCounter(key: string, details: Record<string, unknown>): Promise<number> {
  const prisma = getPrisma()
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO ops_counters (key, count, updated_at)
    VALUES (${key}, 1, NOW())
    ON CONFLICT (key)
    DO UPDATE SET count = ops_counters.count + 1, updated_at = NOW()
    RETURNING count
  `
  const count = Number(rows[0]?.count ?? 0)
  console.error(JSON.stringify({
    level: 'error',
    ...details,
    counter: key,
    failureCount: count,
    at: new Date().toISOString(),
  }))
  return count
}
