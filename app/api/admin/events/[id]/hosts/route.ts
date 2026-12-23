import { revalidateTag } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { BRAND_SITE_KEYS, displayHosts, eventSites, legacyBrandForHosts } from '@/lib/hosts/label'
import { hostTablesReady, loadEventDestinations, loadHosts, loadOneEventHosts, setEventDestinations, setEventHosts } from '@/lib/hosts/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function guard(req: NextRequest) {
  return verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? '')
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await guard(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const event = await getPrisma().event.findUnique({ where: { id }, select: { brand: true } })
  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const [ready, hosts, current, extra] = await Promise.all([hostTablesReady(), loadHosts(), loadOneEventHosts(id), loadEventDestinations([id])])
  return NextResponse.json({ ready, hosts, current, shown: displayHosts(current, event.brand), extraSites: extra.get(id) ?? [], sites: eventSites(current, extra.get(id)) })
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await guard(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = (await req.json().catch(() => ({}))) as { primaryId?: string | null; cohostIds?: string[]; extraSites?: string[] }
  const event = await getPrisma().event.findUnique({ where: { id }, select: { status: true } })
  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const known = new Set((await loadHosts()).map((h) => h.id))
  const primaryId = body.primaryId && known.has(body.primaryId) ? body.primaryId : null
  if (!primaryId && event.status === 'published') return NextResponse.json({ error: 'A published event must have a host' }, { status: 400 })
  const cohostIds = (Array.isArray(body.cohostIds) ? body.cohostIds : []).filter((x) => typeof x === 'string' && known.has(x))
  await setEventHosts(id, primaryId, cohostIds)
  if (Array.isArray(body.extraSites)) {
    await setEventDestinations(id, body.extraSites.filter((x) => (BRAND_SITE_KEYS as readonly string[]).includes(x))).catch(() => {})
  }
  // Keep the older brand setting (which pages list the event) in line with the hosts.
  const hostsNow = await loadHosts()
  const slugs = [primaryId, ...cohostIds].map((hid) => hostsNow.find((h) => h.id === hid)?.slug).filter((x): x is string => !!x)
  if (primaryId) await getPrisma().event.update({ where: { id }, data: { brand: legacyBrandForHosts(slugs) } })
  revalidateTag('public-events')
  revalidateTag('public-event-by-slug')
  const current = await loadOneEventHosts(id)
  return NextResponse.json({ ok: true, current, sites: eventSites(current, (await loadEventDestinations([id])).get(id)) })
}
