import { revalidatePath, revalidateTag } from 'next/cache'
import { NextRequest, NextResponse } from 'next/server'
import { verifyEventManagerAuth } from '@/lib/admin/auth'
import { isTicketKind, optionalText, parseInventoryCap } from '@/lib/admin/tickets'
import { parseBundleSize } from '@/lib/tickets/bundle'
import { saveAutoRelease } from '@/lib/tickets/auto-release'
import { getPrisma } from '@/lib/tickets/db'
import { parsePerPersonLimit, savePerPersonLimit } from '@/lib/tickets/per-person'
import { parseTypeScanRule, saveTypeScanRule } from '@/lib/tickets/type-scan-window'
import { autoReleaseProblem } from '@/lib/tickets/visibility'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!await verifyEventManagerAuth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const required = ['eventId', 'name', 'kind', 'priceCents', 'inventoryCap', 'admits', 'maxPerOrder']
  for (const key of required) {
    if (body[key] === undefined || body[key] === null || body[key] === '') {
      return NextResponse.json({ error: `${key} is required` }, { status: 400 })
    }
  }
  if (!isTicketKind(body.kind)) {
    return NextResponse.json({ error: 'kind must be a valid ticket kind' }, { status: 400 })
  }
  const bundleSize = parseBundleSize(body.bundleSize ?? body.admits)
  if (!bundleSize) {
    return NextResponse.json({ error: 'Tickets per bundle must be a whole number from 1 to 20.' }, { status: 400 })
  }
  const inventoryCap = parseInventoryCap(body.inventoryCap)
  if (inventoryCap === null) {
    return NextResponse.json({ error: 'Capacity must be a whole number of at least 1.' }, { status: 400 })
  }

  const scanRule = body.scanRestriction ? parseTypeScanRule(body.scanRestriction) : null
  if (scanRule && !scanRule.ok) return NextResponse.json({ error: scanRule.error }, { status: 400 })
  const perPerson = parsePerPersonLimit(body.maxPerPerson)
  if (!perPerson.ok) return NextResponse.json({ error: 'Limit per person must be a whole number from 1 to 100, or blank for no limit.' }, { status: 400 })

  if (body.autoRelease === true) {
    const problem = autoReleaseProblem({
      kind: body.kind,
      priceCents: Number(body.priceCents),
      visibility: String(body.visibility ?? 'public'),
      isActive: true,
      presaleOnly: Boolean(body.presaleOnly),
      accessCode: body.accessCode ? String(body.accessCode) : null,
      scheduledReleaseAt: body.scheduledReleaseAt ? String(body.scheduledReleaseAt) : null,
    })
    if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  }

  const event = await getPrisma().event.findUnique({ where: { id: String(body.eventId) }, select: { slug: true } })
  const ticketType = await getPrisma().ticketType.create({
    data: {
      eventId: String(body.eventId),
      name: String(body.name).trim(),
      description: optionalText(body.description),
      kind: body.kind,
      priceCents: Number(body.priceCents),
      currency: body.currency ? String(body.currency) : 'usd',
      inventoryCap,
      admits: bundleSize,
      bundleSize,
      isTable: body.isTable === true,
      minPerOrder: body.minPerOrder ? Number(body.minPerOrder) : 1,
      maxPerOrder: Number(body.maxPerOrder),
      saleStartsAt: body.saleStartsAt ? new Date(String(body.saleStartsAt)) : null,
      saleEndsAt: body.saleEndsAt ? new Date(String(body.saleEndsAt)) : null,
      presaleOnly: Boolean(body.presaleOnly),
      isActive: body.isActive !== false,
      sortOrder: body.sortOrder ? Number(body.sortOrder) : 0,
      groupId: body.groupId ? String(body.groupId) : null,
      visibility: (body.visibility as never) ?? 'public',
      accessCode: body.accessCode ? String(body.accessCode).trim() : null,
      scheduledReleaseAt: body.scheduledReleaseAt ? new Date(String(body.scheduledReleaseAt)) : null,
      releasesAfterTypeId: body.releasesAfterTypeId ? String(body.releasesAfterTypeId) : null,
      promoCodeEligible: body.promoCodeEligible !== false,
    },
  })

  let limitSaved = true
  if (perPerson.limit !== null) {
    try { await savePerPersonLimit(getPrisma(), ticketType.id, perPerson.limit) } catch { limitSaved = false }
  }
  if (scanRule?.ok && scanRule.rule.restricted) {
    try { await saveTypeScanRule(getPrisma(), ticketType.id, scanRule.rule) } catch { limitSaved = false }
  }

  if (body.autoRelease === true) {
    try { await saveAutoRelease(getPrisma(), ticketType.id, true) } catch { limitSaved = false }
  }

  if (event) {
    revalidatePath(`/e/${event.slug}`)
    revalidateTag('public-events')
    revalidateTag('public-event-by-slug')
  }

  if (!limitSaved) {
    return NextResponse.json({ ...ticketType, warning: 'The ticket was added, but its limits, scan restrictions or automatic release were not saved. Run the ticket SQL migrations first.' }, { status: 201 })
  }
  return NextResponse.json(ticketType, { status: 201 })
}
