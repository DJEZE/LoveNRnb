import { revalidateTag } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { displayHosts } from '@/lib/hosts/label'
import { hostTablesReady, loadHosts, loadOneEventHosts, setEventHosts } from '@/lib/hosts/store'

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
  const [ready, hosts, current] = await Promise.all([hostTablesReady(), loadHosts(), loadOneEventHosts(id)])
  return NextResponse.json({ ready, hosts, current, shown: displayHosts(current, event.brand) })
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await guard(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = (await req.json().catch(() => ({}))) as { primaryId?: string | null; cohostIds?: string[] }
  const event = await getPrisma().event.findUnique({ where: { id }, select: { status: true } })
  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const known = new Set((await loadHosts()).map((h) => h.id))
  const primaryId = body.primaryId && known.has(body.primaryId) ? body.primaryId : null
  if (!primaryId && event.status === 'published') return NextResponse.json({ error: 'A published event must have a host' }, { status: 400 })
  const cohostIds = (Array.isArray(body.cohostIds) ? body.cohostIds : []).filter((x) => typeof x === 'string' && known.has(x))
  await setEventHosts(id, primaryId, cohostIds)
  revalidateTag('public-events')
  revalidateTag('public-event-by-slug')
  return NextResponse.json({ ok: true, current: await loadOneEventHosts(id) })
}
