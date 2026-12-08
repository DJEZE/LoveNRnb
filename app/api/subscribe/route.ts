import { NextRequest, NextResponse } from 'next/server'
import { rateLimited } from '@/lib/security/limit'
import { syncBuyerToLaylo } from '@/lib/tickets/laylo'

function toE164(phone: string | undefined): string {
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  return `+${digits}`
}

export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/subscribe', 10, 60 * 60 * 1000)
  if (limited) return limited

  const { email, name, phone } = await req.json()

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  const apiKey = process.env.BREVO_API_KEY
  const listId = process.env.BREVO_LIST_ID

  if (!apiKey || !listId) {
    console.error('Missing BREVO_API_KEY or BREVO_LIST_ID env vars')
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }

  try {
    const [brevoRes] = await Promise.allSettled([
      fetch('https://api.brevo.com/v3/contacts', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': apiKey,
        },
        body: JSON.stringify({
          email,
          attributes: { FIRSTNAME: name ?? '', SMS: toE164(phone) },
          listIds: [Number(listId)],
          updateEnabled: true,
        }),
      }).then(async (res) => {
        const body = res.status !== 204 ? await res.json().catch(() => null) : null
        if (!res.ok && body?.code !== 'duplicate_parameter') {
          throw new Error(body?.message ?? 'Brevo error')
        }
        return res
      }),
      phone
        ? syncBuyerToLaylo({ email, name: name ?? null, phone })
        : Promise.resolve(),
    ])

    if (brevoRes.status === 'rejected') {
      console.error('Brevo subscribe error:', brevoRes.reason)
      return NextResponse.json({ error: 'Subscription failed' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('Subscribe error:', err)
    return NextResponse.json({ error: 'Subscription failed' }, { status: 500 })
  }
}
