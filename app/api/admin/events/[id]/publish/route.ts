import { revalidatePath, revalidateTag } from 'next/cache'
import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { publicVisible } from '@/lib/tickets/visibility'
import { displayHosts } from '@/lib/hosts/label'
import { hostTablesReady, loadOneEventHosts } from '@/lib/hosts/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isSellable(ticket: { isActive: boolean; kind: string; visibility: string }) {
  return ticket.isActive && ticket.visibility !== 'hidden' && publicVisible(ticket.kind)
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params

  const body = await req.json().catch(() => ({})) as { action?: string }
  const isUnpublish = body.action === 'unpublish'
  const prisma = getPrisma()

  const existing = await prisma.event.findUnique({
    where: { id },
    include: { venue: true, ticketTypes: true },
  })
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (isUnpublish) {
    const event = await prisma.event.update({
      where: { id },
      data: { status: 'draft', salesMode: 'off', publishedAt: null },
      include: { venue: true, ticketTypes: { orderBy: { sortOrder: 'asc' } } },
    })
    refreshPublicPages(event.slug)
    return NextResponse.json(event)
  }

  const missing: string[] = []
  if (!existing.name.trim()) missing.push('Add a title')
  if (!(existing.startsAt instanceof Date) || Number.isNaN(existing.startsAt.getTime())) missing.push('Add a start time')
  if (!existing.venue.address.trim()) missing.push('Add the venue street address')
  if (!existing.venue.postalCode.trim()) missing.push('Add the venue ZIP code')
  if (!existing.ticketTypes.some(isSellable)) missing.push('Add at least one sellable ticket')
  // Every public event needs a "Hosted by". Enforced once the host tables exist (they fail open before the SQL is run).
  if (await hostTablesReady()) {
    const hosts = displayHosts(await loadOneEventHosts(id), existing.brand)
    if (!hosts.primary) missing.push('Pick who the event is hosted by')
  }
  if (missing.length > 0) {
    return NextResponse.json({ error: `${missing.join('. ')}.` }, { status: 400 })
  }

  const event = await prisma.event.update({
    where: { id },
    data: {
      status: 'published',
      salesMode: 'onsale',
      confirmation: 'founder_confirmed',
      publishedAt: existing.publishedAt ?? new Date(),
    },
    include: { venue: true, ticketTypes: { orderBy: { sortOrder: 'asc' } } },
  })

  refreshPublicPages(event.slug)
  return NextResponse.json(event)
}

/** Publishing or unpublishing shows up on the event page, /calendar and /events right away, not after the cache expires. */
function refreshPublicPages(slug: string) {
  revalidateTag('public-events')
  revalidateTag('public-event-by-slug')
  revalidatePath(`/e/${slug}`)
  revalidatePath('/calendar')
  revalidatePath('/')
  for (const city of ['houston', 'austin', 'new-orleans', 'philadelphia']) revalidatePath(`/live/${city}`)
  revalidatePath('/events')
}
