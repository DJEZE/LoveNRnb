import { NextRequest, NextResponse } from 'next/server'
import { rateLimited } from '@/lib/security/limit'
import { syncBuyerToLaylo } from '@/lib/tickets/laylo'
import { cleanCity, mergeCities } from '@/lib/accounts/brevo-contact'

async function existingCity(email: string, apiKey: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, { headers: { accept: 'application/json', 'api-key': apiKey } })
    if (!res.ok) return null
    const body = (await res.json().catch(() => null)) as { attributes?: Record<string, unknown> } | null
    return typeof body?.attributes?.CITY === 'string' ? body.attributes.CITY : null
  } catch {
    return null
  }
}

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

  const { email, name, phone, brand, city } = await req.json()

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  const apiKey = process.env.BREVO_API_KEY
  // Brand sign-ups (e.g. the DJEZE site) go to that brand's own Brevo list when one is set, so a buyer or
  // subscriber of one brand is not put on every brand's marketing list. Unknown brands use the main list.
  const brandKey = typeof brand === 'string' && /^(djeze|fifty|offthewall|closequarterz)$/.test(brand) ? brand.toUpperCase() : null
  const listId = (brandKey && process.env[`BREVO_LIST_ID_${brandKey}`]) || process.env.BREVO_LIST_ID
  // A city page's form can send its city. Kept alongside any cities the contact already has.
  const cityTag = cleanCity(city) && apiKey ? mergeCities(await existingCity(email, apiKey), cleanCity(city)) : null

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
          attributes: { FIRSTNAME: name ?? '', SMS: toE164(phone), ...(cityTag ? { CITY: cityTag } : {}) },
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
