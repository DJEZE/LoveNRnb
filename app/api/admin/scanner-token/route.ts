import { NextRequest, NextResponse } from 'next/server'
import { verifySession, createScannerToken, listScannerTokens, revokeScannerToken, SESSION_COOKIE } from '@/lib/admin/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const tokens = await listScannerTokens()
  return NextResponse.json({ tokens: tokens.map((t: { id: string; label: string; isActive: boolean; createdAt: Date }) => ({ id: t.id, label: t.label, isActive: t.isActive, createdAt: t.createdAt })) })
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({})) as { label?: string }
  const label = body.label?.trim() || 'Door scanner'
  const { token: scannerToken, id } = await createScannerToken(label, admin.id)
  return NextResponse.json({ id, token: scannerToken, label })
}

export async function DELETE(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => ({})) as { id?: string }
  if (!body.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  await revokeScannerToken(body.id)
  return NextResponse.json({ ok: true })
}
