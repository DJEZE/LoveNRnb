// Laylo subscriber sync — called after a ticket order is issued.
// Set LAYLO_API_TOKEN in Vercel env vars (from Laylo dashboard → Settings → API).
// If the token is missing the call is silently skipped so it never blocks fulfillment.

export async function syncBuyerToLaylo(buyer: {
  email: string
  name: string | null
  phone: string | null
}): Promise<void> {
  const token = process.env.LAYLO_API_TOKEN
  if (!token) return

  try {
    const res = await fetch('https://api.laylo.com/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-laylo-token': token,
      },
      body: JSON.stringify({
        email: buyer.email,
        name: buyer.name ?? undefined,
        phone: buyer.phone ?? undefined,
      }),
    })
    if (!res.ok) {
      console.error(JSON.stringify({
        level: 'warn',
        msg: 'laylo_sync_failed',
        status: res.status,
        email: buyer.email,
      }))
    }
  } catch (err) {
    console.error(JSON.stringify({
      level: 'warn',
      msg: 'laylo_sync_error',
      error: err instanceof Error ? err.message : String(err),
      email: buyer.email,
    }))
  }
}
