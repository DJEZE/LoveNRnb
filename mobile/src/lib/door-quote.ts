import { parseDollars } from './custom-ticket'

/** Wait this long after the last + or − before asking the server for a price. */
export const QUOTE_WAIT_MS = 250
export const QUOTE_TIMEOUT_MS = 6000

type Item = { ticketTypeId: string; quantity: number }

/** The same tickets in any order are the same cart. */
export function cartKey(items: Item[]): string {
  return items.map((i) => `${i.ticketTypeId}:${i.quantity}`).sort().join(',')
}

/**
 * What to show until the server answers: each ticket's all-in price, as printed under it, times how many.
 * For the screen only, never charged. Null when a price can't be read.
 */
export function estimateCents(items: Item[], tiers: { id: string; allInLabel: string }[]): number | null {
  let total = 0
  for (const item of items) {
    const label = tiers.find((t) => t.id === item.ticketTypeId)?.allInLabel
    const cents = label === 'Free' ? 0 : parseDollars(label ?? '')
    if (cents === null) return null
    total += cents * item.quantity
  }
  return total
}

/** A clear "no" from the server (400s) won't change by asking again. A timeout, dropped signal or 500 might. */
function worthRetrying(e: unknown): boolean {
  const status = (e as { status?: unknown } | null)?.status
  return !(typeof status === 'number' && status >= 400 && status < 500)
}

async function withTimeout<T>(ask: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new Error('The price took too long.')); stop.abort() }, QUOTE_TIMEOUT_MS)
  })
  try {
    return await Promise.race([ask(stop.signal), late])
  } finally {
    clearTimeout(timer)
  }
}

/** Prices a cart, with one retry. Asking again for a cart that is already on its way joins that request. */
export function createQuoter<Q>(ask: (items: Item[], signal: AbortSignal) => Promise<Q>) {
  const running = new Map<string, Promise<Q>>()
  return (items: Item[]): Promise<Q> => {
    const key = cartKey(items)
    const same = running.get(key)
    if (same) return same
    const once = () => withTimeout((signal) => ask(items, signal))
    const run = once()
      .catch((e) => { if (worthRetrying(e)) return once(); throw e })
      .finally(() => running.delete(key))
    running.set(key, run)
    return run
  }
}
