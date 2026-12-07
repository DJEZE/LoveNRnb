// Laylo SMS subscriber sync.
// Set LAYLO_API_TOKEN in Vercel env vars (Laylo dashboard → Settings → API).
// Optionally set LAYLO_DROP_ID to subscribe into a specific drop/list.
// Missing token → silently skipped so it never blocks fulfillment.

function toE164(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  if (digits.length > 7) return `+${digits}`
  return undefined
}

export async function syncBuyerToLaylo(buyer: {
  email: string
  name: string | null
  phone: string | null
  firstName?: string | null
  lastName?: string | null
}): Promise<void> {
  const token = process.env.LAYLO_API_TOKEN
  if (!token) return

  const phone = toE164(buyer.phone)
  const firstName = buyer.firstName || buyer.name?.split(' ')[0] || undefined
  const lastName = buyer.lastName || (buyer.name?.split(' ').slice(1).join(' ') || undefined)
  const dropId = process.env.LAYLO_DROP_ID || undefined

  const payload: Record<string, unknown> = {
    email: buyer.email,
    ...(phone && { phone }),
    ...(firstName && { firstName }),
    ...(lastName && { lastName }),
    ...(dropId && { dropId }),
  }

  try {
    const res = await fetch('https://api.laylo.com/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-laylo-token': token,
      },
      body: JSON.stringify(payload),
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
