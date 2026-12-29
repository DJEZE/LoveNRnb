import { NextRequest, NextResponse } from 'next/server'
import { createSession, sessionCookieOptions, signAdminJWT, ADMIN_JWT_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { consumeHandoffToken, safeAdminPath } from '@/lib/staff/handoff'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function to(req: NextRequest, path: string) {
  const res = NextResponse.redirect(new URL(path, req.url), 303)
  res.headers.set('Cache-Control', 'no-store')
  res.headers.set('Referrer-Policy', 'no-referrer')
  return res
}

/**
 * Spends the one-time token, sets the same two cookies the admin login sets, and sends the browser
 * to /admin (or the admin page asked for). Any problem (used, expired, unknown, not an admin) falls back to the normal login page.
 */
export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token') ?? ''
    const adminUserId = await consumeHandoffToken(token)
    if (!adminUserId) return to(req, '/admin/login')
    const user = await getPrisma().adminUser.findUnique({ where: { id: adminUserId } })
    if (!user || !user.isActive || user.role === 'door_staff') return to(req, '/admin/login')
    const [session, jwt] = await Promise.all([createSession(user.id), signAdminJWT(user.id, user.role)])
    const res = to(req, safeAdminPath(req.nextUrl.searchParams.get('next')))
    res.cookies.set(sessionCookieOptions(session))
    res.cookies.set({
      name: ADMIN_JWT_COOKIE,
      value: jwt,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
    })
    return res
  } catch (error) {
    console.error('[admin-handoff/consume]', error instanceof Error ? error.message : error)
    return to(req, '/admin/login')
  }
}
