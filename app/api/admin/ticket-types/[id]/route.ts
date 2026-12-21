import { revalidatePath, revalidateTag } from 'next/cache'
import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { isTicketKind, optionalText, parseInventoryCap } from '@/lib/admin/tickets'
import { parseBundleSize } from '@/lib/tickets/bundle'
import { getPrisma } from '@/lib/tickets/db'
import { parsePerPersonLimit, savePerPersonLimit } from '@/lib/tickets/per-person'
import { parseTypeScanRule, saveTypeScanRule, type TypeScanRule } from '@/lib/tickets/type-scan-window'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params

  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const updateData: Record<string, unknown> = {}
  let perPersonLimit: number | null | undefined
  let scanRule: TypeScanRule | undefined
  if ('scanRestriction' in body) {
    const parsed = parseTypeScanRule(body.scanRestriction)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
    scanRule = parsed.rule
  }
  if ('maxPerPerson' in body) {
    const parsed = parsePerPersonLimit(body.maxPerPerson)
    if (!parsed.ok) return NextResponse.json({ error: 'Limit per person must be a whole number from 1 to 100, or blank for no limit.' }, { status: 400 })
    perPersonLimit = parsed.limit
  }
  if ('name' in body) updateData.name = String(body.name).trim()
  if ('description' in body) updateData.description = optionalText(body.description)
  if ('kind' in body) {
    if (!isTicketKind(body.kind)) {
      return NextResponse.json({ error: 'kind must be a valid ticket kind' }, { status: 400 })
    }
    updateData.kind = body.kind
  }
  if ('priceCents' in body) updateData.priceCents = Number(body.priceCents)
  if ('inventoryCap' in body) {
    const inventoryCap = parseInventoryCap(body.inventoryCap)
    if (inventoryCap === null) {
      return NextResponse.json({ error: 'Capacity must be a whole number of at least 1.' }, { status: 400 })
    }
    updateData.inventoryCap = inventoryCap
  }
  if ('bundleSize' in body || 'admits' in body) {
    const bundleSize = parseBundleSize('bundleSize' in body ? body.bundleSize : body.admits)
    if (!bundleSize) {
      return NextResponse.json({ error: 'Tickets per bundle must be a whole number from 1 to 20.' }, { status: 400 })
    }
    updateData.bundleSize = bundleSize
    updateData.admits = bundleSize
  }
  if ('minPerOrder' in body) updateData.minPerOrder = Number(body.minPerOrder)
  if ('maxPerOrder' in body) updateData.maxPerOrder = Number(body.maxPerOrder)
  if ('saleStartsAt' in body) updateData.saleStartsAt = body.saleStartsAt ? new Date(String(body.saleStartsAt)) : null
  if ('saleEndsAt' in body) updateData.saleEndsAt = body.saleEndsAt ? new Date(String(body.saleEndsAt)) : null
  if ('presaleOnly' in body) updateData.presaleOnly = Boolean(body.presaleOnly)
  if ('isActive' in body) updateData.isActive = Boolean(body.isActive)
  if ('sortOrder' in body) updateData.sortOrder = Number(body.sortOrder)
  if ('groupId' in body) updateData.groupId = body.groupId ? String(body.groupId) : null
  if ('visibility' in body) updateData.visibility = body.visibility
  if ('accessCode' in body) updateData.accessCode = body.accessCode ? String(body.accessCode).trim() : null
  if ('scheduledReleaseAt' in body) updateData.scheduledReleaseAt = body.scheduledReleaseAt ? new Date(String(body.scheduledReleaseAt)) : null
  if ('releasesAfterTypeId' in body) updateData.releasesAfterTypeId = body.releasesAfterTypeId ? String(body.releasesAfterTypeId) : null
  if ('promoCodeEligible' in body) updateData.promoCodeEligible = Boolean(body.promoCodeEligible)
  if ('isTable' in body) updateData.isTable = body.isTable === true

  const ticketType = await getPrisma().ticketType.update({
    where: { id },
    data: updateData as never,
    include: { event: { select: { slug: true } } },
  })
  if (scanRule) {
    try {
      await saveTypeScanRule(getPrisma(), id, scanRule)
    } catch {
      return NextResponse.json({ error: 'Could not save the scan restrictions. Run the ticket_scan_restrictions SQL in Neon first.' }, { status: 500 })
    }
  }
  if (perPersonLimit !== undefined) {
    try {
      await savePerPersonLimit(getPrisma(), id, perPersonLimit)
    } catch {
      return NextResponse.json({ error: 'Could not save the per-person limit. Run the ticket_limits SQL in Neon first.' }, { status: 500 })
    }
  }

  revalidatePath(`/e/${ticketType.event.slug}`)
  revalidateTag('public-events')
  revalidateTag('public-event-by-slug')

  return NextResponse.json(ticketType)
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params

  const soldCount = await getPrisma().ticket.count({
    where: { ticketTypeId: id, status: { in: ['issued', 'checked_in'] } },
  })
  if (soldCount > 0) {
    return NextResponse.json({ error: 'Cannot delete a ticket type with issued tickets' }, { status: 409 })
  }

  await getPrisma().ticketType.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
