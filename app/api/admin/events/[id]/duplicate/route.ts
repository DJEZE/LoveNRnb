import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { customDoorTicketTypeId } from '@/lib/tickets/door-custom'
import { getPrisma } from '@/lib/tickets/db'
import { ageMinimumFromStored, formatAgePolicy, parseAgeMinimum } from '@/lib/tickets/age'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params

  const source = await getPrisma().event.findUnique({
    where: { id },
    include: { ticketTypes: true, performers: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const baseSlug = `${source.slug}-copy`
  let slug = baseSlug
  let attempt = 0
  while (await getPrisma().event.findUnique({ where: { slug } })) {
    attempt++
    slug = `${baseSlug}-${attempt}`
  }

  const newEvent = await getPrisma().event.create({
    data: {
      name: `${source.name} (Copy)`,
      slug,
      venueId: source.venueId,
      startsAt: source.startsAt,
      endsAt: source.endsAt,
      doorsAt: source.doorsAt,
      agePolicy: formatAgePolicy(parseAgeMinimum(source.ageMinimum) ?? ageMinimumFromStored(source.agePolicy)),
      ageMinimum: parseAgeMinimum(source.ageMinimum) ?? ageMinimumFromStored(source.agePolicy),
      description: source.description,
      longDescription: source.longDescription,
      dresscode: source.dresscode,
      termsAndConditions: source.termsAndConditions,
      admissionCap: source.admissionCap,
      flyerUrl: source.flyerUrl,
      heroImageUrl: source.heroImageUrl,
      spotifyTrackUrl: source.spotifyTrackUrl,
      showGuestlist: source.showGuestlist,
      status: 'draft',
      salesMode: 'off',
      confirmation: 'unconfirmed',
      feeMode: source.feeMode,
      isSample: source.isSample,
    },
  })

  // Duplicate ticket types
  for (const tt of source.ticketTypes) {
    // Belongs to the original event's custom door sales. The copy gets its own on its first one.
    if (tt.id === customDoorTicketTypeId(source.id)) continue
    await getPrisma().ticketType.create({
      data: {
        eventId: newEvent.id,
        name: tt.name,
        description: tt.description,
        kind: tt.kind,
        priceCents: tt.priceCents,
        currency: tt.currency,
        inventoryCap: tt.inventoryCap,
        admits: tt.bundleSize > 1 ? tt.bundleSize : tt.admits,
        bundleSize: tt.bundleSize > 1 ? tt.bundleSize : Math.min(Math.max(tt.admits, 1), 20),
        isTable: tt.isTable,
        saleStartsAt: tt.saleStartsAt,
        saleEndsAt: tt.saleEndsAt,
        minPerOrder: tt.minPerOrder,
        maxPerOrder: tt.maxPerOrder,
        presaleOnly: tt.presaleOnly,
        isActive: tt.isActive,
        sortOrder: tt.sortOrder,
        visibility: tt.visibility,
        accessCode: tt.accessCode,
        scheduledReleaseAt: tt.scheduledReleaseAt,
        releasesAfterTypeId: null,
        promoCodeEligible: tt.promoCodeEligible,
      },
    })
  }

  if (source.performers.length > 0) {
    await getPrisma().eventPerformer.createMany({
      data: source.performers.map((performer) => ({
        eventId: newEvent.id,
        name: performer.name,
        role: performer.role,
        photoUrl: performer.photoUrl,
        linkUrl: performer.linkUrl,
        sortOrder: performer.sortOrder,
      })),
    })
  }

  return NextResponse.json(newEvent, { status: 201 })
}
