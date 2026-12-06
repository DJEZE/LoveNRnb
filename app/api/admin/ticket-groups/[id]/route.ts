import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { optionalText } from '@/lib/admin/tickets'
import { removeTicketGroup, renameTicketGroup } from '@/lib/admin/ticket-groups'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  if ('name' in body) {
    const eventId = typeof body.eventId === 'string' ? body.eventId : ''
    const renamed = await renameTicketGroup(id, eventId, body.name)
    if (!renamed.ok) return NextResponse.json({ error: renamed.error }, { status: renamed.status })
    const extras = groupFields(body)
    if (Object.keys(extras).length === 0) return NextResponse.json(renamed.group)
    const group = await getPrisma().ticketGroup.update({ where: { id }, data: extras })
    return NextResponse.json(group)
  }

  const group = await getPrisma().ticketGroup.update({ where: { id }, data: groupFields(body) })
  return NextResponse.json(group)
}

function groupFields(body: Record<string, unknown>) {
  const data: { description?: string | null; sortOrder?: number; isHidden?: boolean } = {}
  if ('description' in body) data.description = optionalText(body.description)
  if ('sortOrder' in body) data.sortOrder = Number(body.sortOrder)
  if ('isHidden' in body) data.isHidden = Boolean(body.isHidden)
  return data
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await req.json().catch(() => ({})) as { moveTickets?: boolean }
  const result = await removeTicketGroup(id, Boolean(body.moveTickets))
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ ok: true })
}
