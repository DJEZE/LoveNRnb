import { NextResponse, type NextRequest } from 'next/server'
import { isOwner } from '@/lib/fhg/brands'
import { clean, validEmail } from '@/lib/fhg/http'
import { count } from '@/lib/fhg/store'
import { saveSubscriber, syncSubscriber } from '@/lib/fhg/subscribers'
import { rateLimited } from '@/lib/security/limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Newsletter: email and texts are separate yeses, and only the brands picked are used. */
export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/fhg/subscribe', 10, 60 * 60 * 1000)
  if (limited) return limited
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!b) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (clean(b.fax, 50)) return NextResponse.json({ ok: true })
  const first = clean(b.firstName, 80), email = clean(b.email, 200)?.toLowerCase() ?? null, phone = clean(b.phone, 40)
  const emailConsent = b.emailConsent === true, smsConsent = b.smsConsent === true
  const brands = [...new Set((Array.isArray(b.brands) ? b.brands : []).filter(isOwner))]
  if (!first || !validEmail(email)) return NextResponse.json({ error: 'Enter your first name and a valid email' }, { status: 400 })
  if (brands.length === 0) return NextResponse.json({ error: 'Pick at least one brand' }, { status: 400 })
  if (!emailConsent && !smsConsent) return NextResponse.json({ error: 'Choose email, text, or both' }, { status: 400 })
  if (smsConsent && !/^1?\d{10}$/.test((phone ?? '').replace(/\D/g, ''))) return NextResponse.json({ error: 'Add a US phone number to get texts' }, { status: 400 })
  try {
    // Sent on with this sign-up's own choices, so an earlier "yes" is never reused for a different brand.
    const mine = { email, first_name: first, phone, city: clean(b.city, 60), brands, email_consent: emailConsent, sms_consent: smsConsent }
    await saveSubscriber(mine)
    await syncSubscriber(email).catch(() => undefined)
  } catch {
    return NextResponse.json({ error: 'We could not save that. Try again in a moment.' }, { status: 503 })
  }
  await Promise.all(brands.map((x) => count('newsletter_signup', x)))
  return NextResponse.json({ ok: true })
}
