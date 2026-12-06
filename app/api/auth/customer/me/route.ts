import { NextRequest, NextResponse } from 'next/server'
import { getTokenFromCookie, getSessionCustomer } from '@/lib/customer/auth'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const token = getTokenFromCookie(req.headers.get('cookie'))
  const customer = await getSessionCustomer(token)
  if (!customer) return NextResponse.json({ customer: null })
  return NextResponse.json({
    customer: {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      city: customer.city,
      emailVerified: customer.emailVerified,
      marketingEmail: customer.marketingEmail,
      marketingSms: customer.marketingSms,
    },
  })
}
