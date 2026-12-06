import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { parsePerformerInput } from '@/lib/tickets/performers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await req.json().catch(() => null) as { name?: unknown; role?: unknown; photoUrl?: unknown; linkUrl?: unknown } | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  const existing = await getPrisma().eventPerformer.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const parsed = parsePerformerInput({
    name: 'name' in body ? body.name : existing.name,
    role: 'role' in body ? body.role : existing.role,
    photoUrl: 'photoUrl' in body ? body.photoUrl : existing.photoUrl,
    linkUrl: 'linkUrl' in body ? body.linkUrl : existing.linkUrl,
  })
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const performer = await getPrisma().eventPerformer.update({
    where: { id },
    data: parsed.performer,
  })
  return NextResponse.json(performer)
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  await getPrisma().eventPerformer.delete({ where: { id } }).catch(() => null)
  return NextResponse.json({ ok: true })
}
