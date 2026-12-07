import crypto from 'node:crypto'
import type { Tx } from './db'

/** RFC 4648 base32, without padding. 32 symbols, so each character is 5 bits. */
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const RANDOM_LENGTH = 12

export function newPublicNumber(
  sample: boolean,
  bytes: Buffer = crypto.randomBytes(8),
): string {
  let value = BigInt(0)
  for (const byte of bytes) value = (value << BigInt(8)) | BigInt(byte)
  let body = ''
  for (let i = 0; i < RANDOM_LENGTH; i += 1) {
    body = BASE32[Number(value & BigInt(31))] + body
    value >>= BigInt(5)
  }
  return `${sample ? 'SAMPLE' : 'LNR'}-${body}`
}

/** New orders only. Existing public numbers are never rewritten. */
export async function allocatePublicNumber(tx: Tx, sample: boolean): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const publicNumber = newPublicNumber(sample)
    const existing = await tx.order.findUnique({ where: { publicNumber }, select: { id: true } })
    if (!existing) return publicNumber
  }
  throw new Error('Could not allocate an order reference')
}
