import { NextRequest, NextResponse } from 'next/server'
import { getTokenFromCookie, getSessionCustomer } from '@/lib/customer/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'

export async function PATCH(req: NextRequest) {
  const token = getTokenFromCookie(req.headers.get('cookie'))
  const customer = await getSessionCustomer(token)
  if (!customer) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const data: Record<string, unknown> = {}
  if (typeof body.name === 'string' && body.name.trim()) data.name = body.name.trim()
  if (typeof body.phone === 'string') data.phone = body.phone.trim() || null
  if (typeof body.city === 'string') data.city = body.city.trim() || null
  if (typeof body.birthday === 'string') data.birthday = body.birthday ? new Date(body.birthday) : null
  if (typeof body.marketingEmail === 'boolean') data.marketingEmail = body.marketingEmail
  if (typeof body.marketingSms === 'boolean') data.marketingSms = body.marketingSms

  const updated = await getPrisma().customer.update({ where: { id: customer.id }, data })
  return NextResponse.json({
    ok: true,
    customer: { id: updated.id, name: updated.name, email: updated.email, phone: updated.phone, city: updated.city, emailVerified: updated.emailVerified, marketingEmail: updated.marketingEmail, marketingSms: updated.marketingSms },
  })
}
