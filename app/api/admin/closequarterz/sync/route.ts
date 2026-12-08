import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { syncCQChannel } from '@/lib/closequarterz/youtube-sync'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const result = await syncCQChannel()
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    console.error('CQ sync error:', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
