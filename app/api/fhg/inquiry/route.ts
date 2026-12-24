import { NextResponse, type NextRequest } from 'next/server'
import { isOwner, ownerName } from '@/lib/fhg/brands'
import { BUDGETS, PARTNERSHIP_TYPES } from '@/lib/fhg/forms'
import { clean, notifyTeam, validEmail } from '@/lib/fhg/http'
import { count, insertInquiry } from '@/lib/fhg/store'
import { rateLimited } from '@/lib/security/limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Partnership and contact forms. Saved in fhg_inquiries. These people are never added to a marketing list. */
export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/fhg/inquiry', 8, 60 * 60 * 1000)
  if (limited) return limited
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!b || (b.kind !== 'partnership' && b.kind !== 'contact')) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (clean(b.fax, 50)) return NextResponse.json({ ok: true }) // hidden field only bots fill in
  const kind = b.kind
  const name = clean(b.name, 120), email = clean(b.email, 200)?.toLowerCase() ?? null, message = clean(b.message, 4000)
  if (!name || !validEmail(email)) return NextResponse.json({ error: 'Enter your name and a valid email' }, { status: 400 })
  if (!message) return NextResponse.json({ error: 'Add a message' }, { status: 400 })
  const pick = (v: unknown, from: readonly string[]) => (typeof v === 'string' && from.includes(v) ? v : null)
  const type = pick(b.partnershipType, PARTNERSHIP_TYPES)
  if (kind === 'partnership' && (!type || !clean(b.company, 160))) return NextResponse.json({ error: 'Add your company and a partnership type' }, { status: 400 })
  const q = {
    kind, name, email, message, company: clean(b.company, 160), job_title: clean(b.jobTitle, 120), phone: clean(b.phone, 40), website: clean(b.website, 200), partnership_type: type,
    brand: isOwner(b.brand) ? b.brand : null, budget: pick(b.budget, BUDGETS), city: clean(b.city, 120), timeline: clean(b.timeline, 120),
  } as const
  const label = kind === 'partnership' ? 'Partnership inquiry' : 'Contact message'
  const notify = () => notifyTeam(`${label}: ${q.company ?? q.name}`, {
    Name: q.name, Company: q.company, 'Job title': q.job_title, Email: q.email, Phone: q.phone, Website: q.website, 'Partnership type': q.partnership_type, Brand: q.brand ? ownerName(q.brand) : null,
    Budget: q.budget, City: q.city, Timeline: q.timeline, Message: q.message,
  }, 'Manage it in Admin → Website content → Fifty Hospitality website.')
  try {
    await insertInquiry(q)
  } catch {
    // Not saved (database down, or the SQL has not been run yet): an email to the team still gets it through.
    if (await notify()) return NextResponse.json({ ok: true })
    return NextResponse.json({ error: 'We could not save that. Try again in a moment.' }, { status: 503 })
  }
  await Promise.all([notify(), count(kind === 'partnership' ? 'partnership_inquiry' : 'contact_submission', q.partnership_type ?? 'contact')])
  return NextResponse.json({ ok: true })
}
