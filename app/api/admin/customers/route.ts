import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { loadCustomers, readCustomerQuery } from '@/lib/admin/customers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const data = await loadCustomers(readCustomerQuery(new URL(req.url)))
  return NextResponse.json({
    customers: data.customers.map((customer) => ({
      ...customer,
      lastOrderAt: customer.lastOrderAt.toISOString(),
    })),
    events: data.events,
  })
}
