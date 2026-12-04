import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { optionalText } from '@/lib/admin/tickets'
import { removeTicketGroup } from '@/lib/admin/ticket-groups'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const data: { name?: string; description?: string | null; sortOrder?: number; isHidden?: boolean } = {}
  if ('name' in body) {
    const name = String(body.name ?? '').trim()
    if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 })
    data.name = name
  }
  if ('description' in body) data.description = optionalText(body.description)
  if ('sortOrder' in body) data.sortOrder = Number(body.sortOrder)
  if ('isHidden' in body) data.isHidden = Boolean(body.isHidden)

  const group = await getPrisma().ticketGroup.update({ where: { id: params.id }, data })
  return NextResponse.json(group)
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({})) as { moveTickets?: boolean }
  const result = await removeTicketGroup(params.id, Boolean(body.moveTickets))
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ ok: true })
}
