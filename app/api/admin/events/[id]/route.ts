import { revalidatePath, revalidateTag } from 'next/cache'
import { NextRequest, NextResponse } from 'next/server'
import { verifyEventManagerAuth } from '@/lib/admin/auth'
import { longDescriptionError, optionalText, shortDescriptionError } from '@/lib/admin/tickets'
import { formatAgePolicy, parseAgeMinimum } from '@/lib/tickets/age'
import { parseSpotifyTrackUrl } from '@/lib/spotify'
import { zonedLocalToUtc } from '@/lib/tickets/zoned-time'
import { loadAutoReleaseIds } from '@/lib/tickets/auto-release'
import { getPrisma } from '@/lib/tickets/db'
import { loadPerPersonLimits } from '@/lib/tickets/per-person'
import { loadTypeScanRules } from '@/lib/tickets/type-scan-window'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  return verifyEventManagerAuth(req)
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params

  const event = await getPrisma().event.findUnique({
    where: { id },
    include: {
      venue: true,
      ticketTypes: { orderBy: { sortOrder: 'asc' } },
      ticketGroups: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      performers: { orderBy: { sortOrder: 'asc' } },
      _count: { select: { orders: true, tickets: true } },
    },
  })
  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const tierIds = event.ticketTypes.map((tier) => tier.id)
  const [limits, scanRules, autoIds] = await Promise.all([loadPerPersonLimits(getPrisma(), tierIds), loadTypeScanRules(getPrisma(), tierIds), loadAutoReleaseIds(getPrisma(), tierIds)])
  return NextResponse.json({
    ...event,
    ticketTypes: event.ticketTypes.map((tier) => {
      const rule = scanRules.get(tier.id)
      return {
        ...tier,
        maxPerPerson: limits.get(tier.id) ?? null,
        autoRelease: autoIds.has(tier.id),
        scanRestriction: rule
          ? { enabled: rule.restricted, opensAt: rule.opensAt?.toISOString() ?? null, cutoffAt: rule.cutoffAt?.toISOString() ?? null, overrideAllowed: rule.overrideAllowed, message: rule.message }
          : null,
      }
    }),
  })
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params

  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const updateData: Record<string, unknown> = {}
  const textFields = ['name', 'slug', 'venueId', 'dresscode', 'termsAndConditions', 'flyerUrl', 'heroImageUrl', 'status', 'salesMode', 'feeMode']
  if ('scanCutoffAt' in body) {
    updateData.scanCutoffAt = body.scanCutoffAt ? new Date(String(body.scanCutoffAt)) : null
  }
  if ('scanOpensAt' in body) {
    updateData.scanOpensAt = body.scanOpensAt ? new Date(String(body.scanOpensAt)) : null
  }
  if ('scanCutoffLocal' in body || 'scanOpensLocal' in body || 'scanClosesHoursAfterStart' in body || body.stopScanningNow === true) {
    const current = await getPrisma().event.findUnique({
      where: { id },
      include: { venue: { select: { timezone: true } } },
    })
    if (!current) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const zone = current.venue.timezone
    if ('scanCutoffLocal' in body) {
      if (!body.scanCutoffLocal) updateData.scanCutoffAt = null
      else {
        const utc = zonedLocalToUtc(String(body.scanCutoffLocal), zone)
        if (!utc) return NextResponse.json({ error: 'Enter a scan cutoff time.' }, { status: 400 })
        updateData.scanCutoffAt = utc
      }
    }
    if ('scanOpensLocal' in body) {
      if (!body.scanOpensLocal) updateData.scanOpensAt = null
      else {
        const utc = zonedLocalToUtc(String(body.scanOpensLocal), zone)
        if (!utc) return NextResponse.json({ error: 'Enter a scan open time.' }, { status: 400 })
        updateData.scanOpensAt = utc
      }
    }
    if ('scanClosesHoursAfterStart' in body) {
      const hours = Number(body.scanClosesHoursAfterStart)
      if (!Number.isFinite(hours) || hours < 0 || hours > 48) {
        return NextResponse.json({ error: 'Choose how many hours after the start scanning closes.' }, { status: 400 })
      }
      updateData.scanCutoffAt = new Date(current.startsAt.getTime() + hours * 60 * 60 * 1000)
    }
    if (body.stopScanningNow === true) updateData.scanCutoffAt = new Date()
  }
  if ('ageMinimum' in body || 'agePolicy' in body) {
    const age = parseAgeMinimum('ageMinimum' in body ? body.ageMinimum : body.agePolicy)
    if (!age) return NextResponse.json({ error: 'Age must be 18+ or 21+.' }, { status: 400 })
    updateData.ageMinimum = age
    updateData.agePolicy = formatAgePolicy(age)
  }
  for (const key of textFields) {
    if (key in body) updateData[key] = body[key] ? String(body[key]).trim() : null
  }
  if ('description' in body) {
    const description = optionalText(body.description) ?? ''
    const shortError = shortDescriptionError(description)
    if (shortError) return NextResponse.json({ error: shortError }, { status: 400 })
    updateData.description = description
  }
  if ('longDescription' in body) {
    const longDescription = optionalText(body.longDescription)
    const longError = longDescriptionError(longDescription ?? '')
    if (longError) return NextResponse.json({ error: longError }, { status: 400 })
    updateData.longDescription = longDescription
  }
  if ('spotifyTrackUrl' in body) {
    const spotify = parseSpotifyTrackUrl(body.spotifyTrackUrl)
    if (!spotify.ok) return NextResponse.json({ error: spotify.error }, { status: 400 })
    updateData.spotifyTrackUrl = spotify.url
  }
  if ('startsAt' in body && body.startsAt) updateData.startsAt = new Date(String(body.startsAt))
  if ('endsAt' in body) updateData.endsAt = body.endsAt ? new Date(String(body.endsAt)) : null
  if ('doorsAt' in body && body.doorsAt) updateData.doorsAt = new Date(String(body.doorsAt))
  if ('admissionCap' in body) updateData.admissionCap = body.admissionCap ? Number(body.admissionCap) : null
  if ('isSample' in body) updateData.isSample = Boolean(body.isSample)
  if ('showGuestlist' in body) {
    if (typeof body.showGuestlist !== 'boolean') {
      return NextResponse.json({ error: 'showGuestlist must be true or false.' }, { status: 400 })
    }
    updateData.showGuestlist = body.showGuestlist
  }
  if ('slug' in body && updateData.slug) {
    updateData.slug = String(updateData.slug).toLowerCase().replace(/[^a-z0-9-]/g, '-')
  }

  const event = await getPrisma().event.update({
    where: { id },
    data: updateData as never,
    include: { venue: true, ticketTypes: true },
  })

  revalidatePath(`/e/${event.slug}`)
  revalidateTag('public-events')
  revalidateTag('public-event-by-slug')

  return NextResponse.json(event)
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params

  const paidOrders = await getPrisma().order.count({
    where: { eventId: id, status: { in: ['paid', 'partially_refunded', 'disputed'] } },
  })
  if (paidOrders > 0) {
    return NextResponse.json({ error: 'Cannot delete an event with paid orders' }, { status: 409 })
  }

  await getPrisma().event.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
