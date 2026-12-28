import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function admin(req: NextRequest) {
  const user = await verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? '')
  return user && user.role !== 'door_staff' ? user : null
}

/** Door staff are AdminUser rows with role door_staff. They sign in with the app (Clerk), never the web admin. */
export async function GET(req: NextRequest) {
  if (!await admin(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const prisma = getPrisma()
  const eventInfo = { id: true, name: true, startsAt: true, venue: { select: { city: true, timezone: true } } } as const
  const [staff, events] = await Promise.all([
    prisma.adminUser.findMany({
      where: { role: 'door_staff' },
      orderBy: { email: 'asc' },
      select: { id: true, email: true, isActive: true, eventId: true, event: { select: eventInfo } },
    }),
    // Same "last night still counts" window as Door mode.
    prisma.event.findMany({
      where: { status: 'published', startsAt: { gte: new Date(Date.now() - 36 * 60 * 60 * 1000) } },
      orderBy: { startsAt: 'asc' },
      select: eventInfo,
    }),
  ])
  return NextResponse.json({ staff, events })
}

export async function POST(req: NextRequest) {
  if (!await admin(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null) as { action?: string; email?: string; id?: string; eventId?: string } | null
  const prisma = getPrisma()
  if (body?.action === 'add') {
    const email = (body.email ?? '').trim().toLowerCase()
    if (!EMAIL.test(email) || email.length > 200) return NextResponse.json({ error: 'Enter a valid email.' }, { status: 400 })
    const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : ''
    if (!eventId) return NextResponse.json({ error: 'Choose the event this person is working.' }, { status: 400 })
    if (!await prisma.event.findUnique({ where: { id: eventId }, select: { id: true } })) {
      return NextResponse.json({ error: 'That event was not found.' }, { status: 404 })
    }
    const existing = await prisma.adminUser.findUnique({ where: { email } })
    if (existing && existing.role !== 'door_staff') {
      return NextResponse.json({ error: 'That email is already an admin.' }, { status: 409 })
    }
    if (existing) {
      await prisma.adminUser.update({ where: { id: existing.id }, data: { isActive: true, eventId } })
    } else {
      // Not a password format, so this row can never sign in to the web admin.
      await prisma.adminUser.create({ data: { email, passwordHash: `disabled:${crypto.randomBytes(16).toString('hex')}`, role: 'door_staff', isActive: true, eventId } })
    }
    return NextResponse.json({ ok: true })
  }
  if (body?.action === 'remove' && body.id) {
    await prisma.adminUser.updateMany({ where: { id: body.id, role: 'door_staff' }, data: { isActive: false } })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'Bad request' }, { status: 400 })
}
