import { NextRequest, NextResponse } from 'next/server'
import { getTokenFromCookie, deleteSession, clearSessionCookie } from '@/lib/customer/auth'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const token = getTokenFromCookie(req.headers.get('cookie'))
  if (token) await deleteSession(token)
  const res = NextResponse.json({ ok: true })
  res.headers.set('Set-Cookie', clearSessionCookie())
  return res
}
