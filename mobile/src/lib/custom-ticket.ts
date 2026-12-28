// Same limits as the server (lib/tickets/door-custom.ts), which checks them again.
export const CUSTOM_MIN_CENTS = 100
export const CUSTOM_MAX_CENTS = 500_000
export const CUSTOM_NOTE_MAX = 60

/** "25", "$25.00" or "1,250.5" to cents. Null while it isn't a complete dollar amount. */
export function parseDollars(text: string): number | null {
  const match = /^\$?(\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.(\d{0,2}))?$/.exec(text.trim())
  if (!match) return null
  return Number(match[1].replace(/,/g, '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

/** Why this amount can't be charged, or null when it can. */
export function customAmountProblem(cents: number | null): string | null {
  if (cents === null) return 'Enter an amount, like 25.00.'
  if (cents < CUSTOM_MIN_CENTS) return 'The smallest custom amount is $1.00.'
  if (cents > CUSTOM_MAX_CENTS) return 'The largest custom amount is $5,000.00.'
  return null
}

/** Door staff count packs, so the row says how many tickets one pack is. */
export function doorPriceLabel(tier: { size: number; allInLabel: string }): string {
  return tier.size > 1 ? `${tier.size}-pack · ${tier.allInLabel}` : tier.allInLabel
}
