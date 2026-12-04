import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { loadCustomers, readCustomerQuery } from '@/lib/admin/customers'
import { customersToCsv } from '@/lib/tickets/customers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { customers } = await loadCustomers(readCustomerQuery(new URL(req.url)))
  return new NextResponse(customersToCsv(customers), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="customers.csv"',
      'cache-control': 'no-store',
    },
  })
}
