import { NextResponse, type NextRequest } from 'next/server'
import { rateLimited } from '@/lib/security/limit'
import { getPrisma } from '@/lib/tickets/db'
import { cleanPromoterCode, guestlistState, REQUEST_KIND_LABEL, REQUEST_KINDS, reservationQuote, sectionsLeft, type RequestKind } from '@/lib/nightlife/rules'
import { bookedBySection, guestlistHeadcount, insertRequest, loadSections, loadSettings, promoterByCode } from '@/lib/nightlife/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SITES = new Set(['fiftyhospitality', 'lovenrnb', 'offthewall', 'closequarterz', 'djeze'])

function text(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max)
  return t || null
}

function escapeHtml(v: string) {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Guestlist sign-ups, section reservations, birthdays, team applications and contact messages from the brand
 * sites. Everything is checked here (event on sale, guestlist cutoff and cap, section left), never trusted
 * from the browser. Nothing is charged: section requests are confirmed by the team.
 */
export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/nightlife/request', 12, 60 * 60 * 1000)
  if (limited) return limited
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!b) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const kind = b.kind as RequestKind
  if (!(REQUEST_KINDS as readonly string[]).includes(kind)) return NextResponse.json({ error: 'Pick a request type' }, { status: 400 })
  const name = text(b.name, 120)
  const email = text(b.email, 200)?.toLowerCase() ?? null
  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Enter your name and a valid email' }, { status: 400 })
  const phone = text(b.phone, 40)
  const site = typeof b.site === 'string' && SITES.has(b.site) ? b.site : 'fiftyhospitality'
  const partySize = Math.min(30, Math.max(1, Math.round(Number(b.partySize) || 1)))
  const occasion = text(b.occasion, 80)
  const message = text(b.message, 2000)
  const code = cleanPromoterCode(b.promoter)
  const promoter = code ? await promoterByCode(code) : null

  let eventId: string | null = null
  let sectionId: string | null = null
  let eventName: string | null = null
  if (kind === 'guestlist' || kind === 'section' || kind === 'birthday') {
    const id = text(b.eventId, 64)
    if (kind !== 'birthday' && !id) return NextResponse.json({ error: 'Pick an event' }, { status: 400 })
    if (id) {
      const event = await getPrisma().event.findUnique({ where: { id }, select: { id: true, name: true, status: true, confirmation: true, startsAt: true, isSample: true } })
      if (!event || event.status !== 'published' || event.confirmation !== 'founder_confirmed' || event.isSample) {
        return NextResponse.json({ error: 'That event is not available' }, { status: 404 })
      }
      eventId = event.id
      eventName = event.name
      if (kind === 'guestlist') {
        const state = guestlistState(await loadSettings(event.id), event.startsAt, new Date(), await guestlistHeadcount(event.id), partySize)
        if (!state.open) return NextResponse.json({ error: state.reason }, { status: 409 })
      }
      if (kind === 'section' || (kind === 'birthday' && b.sectionId)) {
        const sid = text(b.sectionId, 64)
        const section = (await loadSections([event.id])).find((s) => s.id === sid)
        if (!section || !section.active) return NextResponse.json({ error: 'Pick a section' }, { status: 400 })
        if (sectionsLeft(section, (await bookedBySection([event.id])).get(section.id) ?? 0) <= 0) {
          return NextResponse.json({ error: `${section.name} is fully booked` }, { status: 409 })
        }
        sectionId = section.id
        const quote = reservationQuote(section, occasion)
        await notify(kind, { name, email, phone, partySize, occasion, eventName, section: section.name, fee: quote.reservationFeeCents, bottleMin: quote.bottleMinimumCents, promoter: promoter?.name ?? null, message })
        const id = await insertRequest({ kind, site, eventId, sectionId, promoterId: promoter?.id ?? null, name, email, phone, partySize, occasion, message })
        return NextResponse.json({ ok: true, id, quote })
      }
    }
  }

  const id = await insertRequest({ kind, site, eventId, sectionId, promoterId: promoter?.id ?? null, name, email, phone, partySize, occasion, message }).catch(() => null)
  if (!id) return NextResponse.json({ error: 'We could not save that. Try again in a moment.' }, { status: 503 })
  await notify(kind, { name, email, phone, partySize, occasion, eventName, section: null, fee: null, bottleMin: null, promoter: promoter?.name ?? null, message })
  return NextResponse.json({ ok: true, id })
}

async function notify(kind: RequestKind, f: Record<string, string | number | null>) {
  const apiKey = process.env.BREVO_API_KEY
  const to = process.env.BREVO_NOTIFY_EMAIL
  const from = process.env.BREVO_SENDER_EMAIL
  if (!apiKey || !to || !from) return
  const rows = Object.entries(f).filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => `<tr><td style="padding:4px 10px;color:#999">${escapeHtml(k)}</td><td style="padding:4px 10px">${escapeHtml(String(k === 'fee' || k === 'bottleMin' ? `$${(Number(v) / 100).toFixed(2)}` : v))}</td></tr>`).join('')
  await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': apiKey },
    body: JSON.stringify({
      sender: { name: 'Fifty Hospitality', email: from },
      to: [{ email: to }],
      subject: `${REQUEST_KIND_LABEL[kind]}: ${String(f.name).slice(0, 80)}${f.eventName ? ` — ${String(f.eventName).slice(0, 80)}` : ''}`,
      htmlContent: `<h2>${REQUEST_KIND_LABEL[kind]}</h2><table>${rows}</table><p>Manage it in Admin → Nightlife.</p>`,
    }),
  }).catch(() => null)
}
