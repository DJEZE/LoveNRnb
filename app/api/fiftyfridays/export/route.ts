import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { can, currentViewer, type Capability } from '@/lib/fiftyfridays/access'
import { reconcileSession } from '@/lib/fiftyfridays/confirm'
import { loadBookings, loadCommissions, sessionReport } from '@/lib/fiftyfridays/reports'
import { audit, loadSessions, sessionByDate } from '@/lib/fiftyfridays/store'
import { toCsv } from '@/lib/partners/csv'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NEEDS: Record<string, Capability> = { bookings: 'contacts', sections: 'contacts', customers: 'contacts', commissions: 'finance', finance: 'finance' }
const d = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2))

export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get('type') ?? ''
  const viewer = await currentViewer()
  if (!viewer || !NEEDS[type] || !can(viewer, NEEDS[type])) return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  const session = await sessionByDate(req.nextUrl.searchParams.get('date') ?? '')
  let csv = ''
  if (type === 'bookings' || type === 'sections') {
    if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    await reconcileSession(session.id)
    const rows = await loadBookings(session.id, { kinds: type === 'sections' ? ['section', 'celebration'] : ['ladies_rsvp', 'admission', 'guestlist', 'comp'] })
    csv = toCsv(['friday', 'type', 'status', 'section', 'bottle_minimum', 'name', 'email', 'phone', 'party', 'quantity', 'occasion', 'promoter', 'fee_or_price_usd', 'order'], rows.map((b) => [session.date, b.kind, b.status, b.section, b.bottles, b.name, b.email, b.phone, b.party, b.quantity, b.occasion, b.promoter, d(b.faceCents), b.orderNumber]))
  } else if (type === 'commissions') {
    csv = toCsv(['friday', 'promoter', 'guest', 'section', 'amount_usd', 'status', 'reference'], (await loadCommissions()).map((c) => [c.date, c.promoter, c.guest, c.section, d(c.amountCents), c.status, c.reference]))
  } else if (type === 'customers') {
    const rows = await getPrisma().$queryRaw<{ email: string; name: string; phone: string | null; n: bigint; mail: boolean; sms: boolean }[]>(Prisma.sql`
      SELECT email, MAX(name) AS name, MAX(phone) AS phone, COUNT(*) AS n, (ARRAY_AGG(email_consent ORDER BY created_at DESC))[1] AS mail, (ARRAY_AGG(sms_consent ORDER BY created_at DESC))[1] AS sms FROM experience_bookings WHERE order_id IS NOT NULL GROUP BY email ORDER BY email`)
    csv = toCsv(['name', 'email', 'phone', 'bookings', 'email_consent', 'text_consent'], rows.map((r) => [r.name, r.email, r.phone, Number(r.n), r.mail ? 'yes' : 'no', r.sms ? 'yes' : 'no']))
  } else {
    const rows: unknown[][] = []
    for (const s of await loadSessions()) {
      if (s.status === 'canceled' || (session && s.date > session.date)) continue
      const r = await sessionReport(s)
      rows.push([s.date, d(r.admissionCents), d(r.retainedFeesCents), d(r.sectionFeesCents), d(r.owedCents), d(r.pnl.retainedSectionCents), d(r.finance.sectionBottleCents), d(r.finance.generalBarCents), d(r.pnl.barCommissionCents), d(r.finance.sponsorshipCents), d(r.finance.otherRevenueCents), d(r.pnl.revenueCents), d(r.pnl.expensesCents), d(r.pnl.profitCents)])
    }
    csv = toCsv(['friday', 'admission', 'ticket_fees_kept', 'section_fees_collected', 'owed_to_promoters', 'section_fees_kept', 'section_bottle_sales', 'general_bar_sales', 'bar_commission', 'sponsorship', 'other', 'revenue', 'expenses', 'estimated_profit'], rows)
  }
  await audit(viewer.email, 'export', type, { date: session?.date ?? null })
  return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'private, no-store', 'Content-Disposition': `attachment; filename="fifty-fridays-${type}-${session?.date ?? 'all'}.csv"` } })
}
