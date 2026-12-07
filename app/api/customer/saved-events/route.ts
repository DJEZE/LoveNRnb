import { NextRequest, NextResponse } from 'next/server'
import { readClerkProfile } from '@/lib/accounts/session'
import { upsertClerkUser, viewerForClerkUser } from '@/lib/accounts/sync'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const profile = await readClerkProfile()
  if (!profile) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const viewer = await viewerForClerkUser(profile.clerkUserId)
  if (viewer.deleted) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  if (!viewer.customerId) return NextResponse.json({ events: [] })
  const rows = await getPrisma().savedEvent.findMany({
    where: { customerId: viewer.customerId },
    include: { event: { select: { slug: true, name: true, startsAt: true } } },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json({
    events: rows.map((row) => ({
      slug: row.event.slug,
      name: row.event.name,
      startsAt: row.event.startsAt.toISOString(),
    })),
  })
}

export async function POST(req: NextRequest) {
  return save(req, true)
}

export async function DELETE(req: NextRequest) {
  return save(req, false)
}

async function save(req: NextRequest, keep: boolean) {
  const profile = await readClerkProfile()
  if (!profile) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const body = await req.json().catch(() => null) as { slug?: unknown } | null
  const slug = typeof body?.slug === 'string' ? body.slug.trim() : ''
  if (!slug) return NextResponse.json({ error: 'Missing event.' }, { status: 400 })
  const event = await getPrisma().event.findUnique({ where: { slug }, select: { id: true } })
  if (!event) return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
  const viewer = await viewerForClerkUser(profile.clerkUserId)
  if (viewer.deleted) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const customerId = viewer.customerId ?? await upsertClerkUser(profile)
  if (keep) {
    await getPrisma().savedEvent.upsert({
      where: { customerId_eventId: { customerId, eventId: event.id } },
      update: {},
      create: { customerId, eventId: event.id },
    })
  } else {
    await getPrisma().savedEvent.deleteMany({ where: { customerId, eventId: event.id } })
  }
  return NextResponse.json({ ok: true, saved: keep })
}
