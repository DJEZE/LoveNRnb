import crypto from 'node:crypto'

export const CLAIM_CODE_TTL_MS = 15 * 60 * 1000

export function newClaimCode(randomInt: (max: number) => number = (max) => crypto.randomInt(max)): string {
  return randomInt(1_000_000).toString().padStart(6, '0')
}

export function hashClaimCode(orderId: string, code: string): string {
  return crypto.createHash('sha256').update(`${orderId}:${code}`).digest('hex')
}

export function claimCodeMatches(orderId: string, code: string, hash: string): boolean {
  const actual = Buffer.from(hashClaimCode(orderId, code))
  const expected = Buffer.from(hash)
  if (actual.length !== expected.length) return false
  return crypto.timingSafeEqual(actual, expected)
}

export function claimEmail(orderNumber: string, code: string): { subject: string; text: string } {
  return {
    subject: `LoveNRnB code for order ${orderNumber}`,
    text: `Your code for order ${orderNumber} is ${code}. It expires in 15 minutes. If you did not ask for this, you can ignore this email.`,
  }
}
