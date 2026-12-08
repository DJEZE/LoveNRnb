import crypto from 'node:crypto'

/** Compare two secrets without leaking which byte differed or how long they are. */
export function secretsMatch(left: string, right: string): boolean {
  const actual = crypto.createHash('sha256').update(left, 'utf8').digest()
  const expected = crypto.createHash('sha256').update(right, 'utf8').digest()
  return crypto.timingSafeEqual(actual, expected)
}

/** The token from `Authorization: Bearer <token>`. Anything else is empty. */
export function bearerToken(header: string | null): string {
  if (!header) return ''
  const match = /^Bearer ([^\s]+)$/.exec(header.trim())
  return match?.[1] ?? ''
}

/**
 * True only when a non-empty secret is configured and the bearer token matches it.
 * An unset or blank secret never authorizes the caller.
 */
export function bearerAuthorized(header: string | null, secret: string | undefined): boolean {
  const expected = secret?.trim() ?? ''
  if (!expected) return false
  return secretsMatch(bearerToken(header), expected)
}
