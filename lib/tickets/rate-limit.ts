import { CHECKOUT_RATE_LIMIT, CHECKOUT_RATE_WINDOW_MS } from './config'
import { getPrisma } from './db'
import crypto from 'node:crypto'

export async function consumeRateLimit(input: {
  route: string
  subject: string
  limit?: number
  windowMs?: number
  now?: Date
}): Promise<{ allowed: boolean; retryAt: Date }> {
  const limit = input.limit ?? CHECKOUT_RATE_LIMIT
  const windowMs = input.windowMs ?? CHECKOUT_RATE_WINDOW_MS
  const now = input.now ?? new Date()
  const windowStartMs = Math.floor(now.getTime() / windowMs) * windowMs
  const windowStart = new Date(windowStartMs)
  const retryAt = new Date(windowStartMs + windowMs)
  const prisma = getPrisma()
  const id = crypto.randomUUID()

  await prisma.$executeRaw`
    DELETE FROM rate_limit_buckets
    WHERE window_start < ${new Date(now.getTime() - 24 * 60 * 60 * 1000)}
  `

  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limit_buckets (id, route, subject, window_start, count)
    VALUES (${id}, ${input.route}, ${input.subject}, ${windowStart}, 1)
    ON CONFLICT (route, subject, window_start)
    DO UPDATE SET count = rate_limit_buckets.count + 1
    RETURNING count
  `
  const count = Number(rows[0]?.count ?? limit + 1)
  return { allowed: count <= limit, retryAt }
}

function firstIp(value: string | null): string {
  return value?.split(',')[0]?.trim().slice(0, 80) ?? ''
}

/**
 * Prefer the platform's real client IP. The left-most X-Forwarded-For value
 * can be supplied by the caller, so it is only a fallback.
 */
export function clientIp(forwardedFor: string | null, realIp: string | null): string {
  return firstIp(realIp) || firstIp(forwardedFor) || 'unknown'
}
