import crypto from 'node:crypto'

/** A walk-up buyer who gives no email gets a placeholder address. Nothing is ever sent to it. */
export const DOOR_PLACEHOLDER_DOMAIN = 'door.lovenrnb.com'

export function isDoorPlaceholderEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase().endsWith(`@${DOOR_PLACEHOLDER_DOMAIN}`)
}

export function doorPlaceholderEmail(seed: string): string {
  const id = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16)
  return `walkup-${id}@${DOOR_PLACEHOLDER_DOMAIN}`
}
