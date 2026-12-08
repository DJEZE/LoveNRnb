import { NextRequest, NextResponse } from 'next/server'
import { hashPassword } from '@/lib/admin/auth'
import { secretsMatch } from '@/lib/security/compare'
import { rateLimited } from '@/lib/security/limit'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const setupToken = process.env.ADMIN_SETUP_TOKEN?.trim()
  if (!setupToken) {
    return NextResponse.json({ error: 'Setup is disabled. Set ADMIN_SETUP_TOKEN to enable.' }, { status: 403 })
  }

  const limited = await rateLimited(req, 'POST /api/admin/setup', 8, 60 * 60 * 1000)
  if (limited) return limited

  const body = await req.json().catch(() => null) as {
    token?: string
    email?: string
    password?: string
  } | null

  if (!body?.token || !body.email || !body.password) {
    return NextResponse.json({ error: 'token, email, and password are required' }, { status: 400 })
  }

  if (!secretsMatch(body.token, setupToken)) {
    return NextResponse.json({ error: 'Invalid setup token' }, { status: 403 })
  }

  if (body.password.length < 12) {
    return NextResponse.json({ error: 'Password must be at least 12 characters' }, { status: 400 })
  }

  const existing = await getPrisma().adminUser.findFirst()
  if (existing) {
    return NextResponse.json({ error: 'An admin user already exists. Use the login flow.' }, { status: 409 })
  }

  const passwordHash = await hashPassword(body.password)
  const user = await getPrisma().adminUser.create({
    data: {
      email: body.email.toLowerCase().trim(),
      passwordHash,
      role: 'super_admin',
    },
  })

  return NextResponse.json({ ok: true, id: user.id, email: user.email })
}
