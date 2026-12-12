import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { syncBuyerToLaylo } from '@/lib/tickets/laylo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!process.env.LAYLO_API_TOKEN) {
    return NextResponse.json({ error: 'LAYLO_API_TOKEN is not configured' }, { status: 500 })
  }

  const prisma = getPrisma()

  // Collect all unique contacts: customers + order buyers
  const [customers, orders] = await Promise.all([
    prisma.customer.findMany({
      where: { deletedAt: null, marketingSms: true },
      select: { email: true, name: true, phone: true },
    }),
    prisma.order.findMany({
      where: { status: { in: ['paid', 'partially_refunded'] } },
      select: { email: true, name: true, buyerPhone: true, phone: true },
    }),
  ])

  // Dedupe by email
  const seen = new Set<string>()
  const contacts: { email: string; name: string | null; phone: string | null }[] = []

  for (const c of customers) {
    if (!c.email || seen.has(c.email.toLowerCase())) continue
    seen.add(c.email.toLowerCase())
    contacts.push({ email: c.email, name: c.name, phone: c.phone })
  }

  for (const o of orders) {
    if (!o.email || seen.has(o.email.toLowerCase())) continue
    seen.add(o.email.toLowerCase())
    contacts.push({ email: o.email, name: o.name, phone: o.buyerPhone ?? o.phone })
  }

  let synced = 0
  let failed = 0
  const errors: { email: string; status?: number; error: string }[] = []

  for (const contact of contacts) {
    try {
      const result = await syncBuyerToLaylo({
        email: contact.email,
        name: contact.name,
        phone: contact.phone,
      })
      if (result.ok) {
        synced++
      } else {
        failed++
        errors.push({
          email: contact.email,
          ...(result.status !== undefined ? { status: result.status } : {}),
          error: result.error ?? (result.skipped ? 'Laylo sync skipped' : 'Laylo sync failed'),
        })
      }
    } catch (err) {
      failed++
      const raw = err instanceof Error ? err.message : 'Laylo sync failed'
      const secret = process.env.LAYLO_API_TOKEN ?? ''
      errors.push({
        email: contact.email,
        error: secret ? raw.split(secret).join('[redacted]') : raw,
      })
    }
    // Small delay to avoid hammering Laylo API
    await new Promise((r) => setTimeout(r, 100))
  }

  return NextResponse.json({
    total: contacts.length,
    synced,
    failed,
    ...(errors.length > 0 ? { errors } : {}),
  })
}
