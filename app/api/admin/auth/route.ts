import { NextRequest, NextResponse } from 'next/server'
import {
  verifyPassword,
  createSession,
  deleteSession,
  verifySession,
  signAdminJWT,
  sessionCookieOptions,
  SESSION_COOKIE,
  ADMIN_JWT_COOKIE,
} from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null) as {
      action?: string
      email?: string
      password?: string
    } | null

    if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

    if (body.action === 'logout') {
      const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
      await deleteSession(token)
      const res = NextResponse.json({ ok: true })
      res.cookies.set({ ...sessionCookieOptions('', 0), maxAge: 0 })
      res.cookies.set({ name: ADMIN_JWT_COOKIE, value: '', maxAge: 0, httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' })
      return res
    }

    if (body.action === 'login') {
      if (!body.email || !body.password) {
        return NextResponse.json({ error: 'Email and password required' }, { status: 400 })
      }
      const user = await getPrisma().adminUser.findUnique({
        where: { email: body.email.toLowerCase().trim() },
      })
      if (!user || !user.isActive) {
        // Timing-safe: always do the work
        await verifyPassword(body.password, 'pbkdf2:sha256:100000:invalid:invalid')
        return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
      }
      const valid = await verifyPassword(body.password, user.passwordHash)
      if (!valid) {
        return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
      }
      const [token, jwt] = await Promise.all([
        createSession(user.id),
        signAdminJWT(user.id, user.role),
      ])
      const res = NextResponse.json({ ok: true })
      res.cookies.set(sessionCookieOptions(token))
      res.cookies.set({ name: ADMIN_JWT_COOKIE, value: jwt, httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 30 * 24 * 60 * 60 })
      return res
    }

    // GET current user via POST (for client-side auth check)
    if (body.action === 'me') {
      const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
      const user = await verifySession(token)
      if (!user) return NextResponse.json({ user: null }, { status: 401 })
      return NextResponse.json({ user: { email: user.email, role: user.role } })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (error) {
    console.error('[admin/auth]', error)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
