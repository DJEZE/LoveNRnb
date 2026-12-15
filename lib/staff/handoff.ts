import crypto from 'node:crypto'
import { getPrisma } from '@/lib/tickets/db'

export const HANDOFF_TTL_MS = 60_000

export function hashHandoffToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

/** Makes a one-time token for an admin. Only the hash is stored. */
export async function createHandoffToken(adminUserId: string, now = new Date()): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url')
  await getPrisma().adminHandoffToken.create({
    data: {
      tokenHash: hashHandoffToken(token),
      adminUserId,
      expiresAt: new Date(now.getTime() + HANDOFF_TTL_MS),
    },
  })
  // Old rows are useless after a day. Clean a few so the table stays tiny.
  void getPrisma().adminHandoffToken
    .deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } } })
    .catch(() => {})
  return token
}

/**
 * Spends a token exactly once. The UPDATE only matches an unused, unexpired row, so two
 * taps at the same time cannot both win. Returns the admin user id, or null.
 */
export async function consumeHandoffToken(token: string, now = new Date()): Promise<string | null> {
  if (!token || token.length < 20 || token.length > 100) return null
  const hash = hashHandoffToken(token)
  const prisma = getPrisma()
  const claimed = await prisma.adminHandoffToken.updateMany({
    where: { tokenHash: hash, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  })
  if (claimed.count !== 1) return null
  const row = await prisma.adminHandoffToken.findUnique({ where: { tokenHash: hash } })
  return row?.adminUserId ?? null
}
