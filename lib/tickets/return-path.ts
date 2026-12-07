/** Shared by the return page and the browser poller. No secrets and no server imports. */

export const TICKET_RETURN_STATUS_PATH = '/api/tickets/return-status'
export const TICKET_RETURN_POLL_MS = 1500
export const TICKET_RETURN_POLL_DEADLINE_MS = 30_000

export function ticketReturnPath(paymentIntentId: string, clientSecret: string): string {
  const params = new URLSearchParams()
  params.set('payment_intent', paymentIntentId)
  params.set('payment_intent_client_secret', clientSecret)
  return `/buy/success?${params.toString()}`
}

/** Poll while Stripe is still confirming. After the deadline, show the static fallback. */
export function ticketReturnWait(elapsedMs: number): 'polling' | 'confirming' {
  return elapsedMs >= TICKET_RETURN_POLL_DEADLINE_MS ? 'confirming' : 'polling'
}

export function screenForReturn(
  state: 'processing' | 'confirming' | 'unauthorized',
  elapsedMs: number,
): 'polling' | 'confirming' | 'unauthorized' {
  if (state === 'unauthorized') return 'unauthorized'
  if (state === 'confirming') return 'confirming'
  return ticketReturnWait(elapsedMs)
}
