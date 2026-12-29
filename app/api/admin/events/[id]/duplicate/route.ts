import { NextRequest, NextResponse } from 'next/server'
import { verifyEventManagerAuth } from '@/lib/admin/auth'
import { customDoorTicketTypeId } from '@/lib/tickets/door-custom'
import { copyEventHostLinks, hostTablesReady } from '@/lib/hosts/store'
import { getPrisma } from '@/lib/tickets/db'
import { ageMinimumFromStored, formatAgePolicy, parseAgeMinimum } from '@/lib/tickets/age'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await verifyEventManagerAuth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params

  const source = await getPrisma().event.findUnique({
    where: { id },
    include: { ticketTypes: true, ticketGroups: true, performers: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const baseSlug = `${source.slug}-copy`
  let slug = baseSlug
  let attempt = 0
  while (await getPrisma().event.findUnique({ where: { slug } })) {
    attempt++
    slug = `${baseSlug}-${attempt}`
  }

  // All or nothing, so a failure never leaves a half-copied event behind.
  const copyHosts = await hostTablesReady()
  const newEvent = await getPrisma().$transaction(async (tx) => {
    const created = await tx.event.create({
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
        brand: source.brand,
      },
    })

    if (copyHosts) await copyEventHostLinks(tx, source.id, created.id)

    // Old id -> new id, so the copied tickets point at the copy's own groups and tiers.
    const groupIds = new Map<string, string>()
    for (const group of source.ticketGroups) {
      const copy = await tx.ticketGroup.create({
        data: {
          eventId: created.id,
          name: group.name,
          description: group.description,
          sortOrder: group.sortOrder,
          isHidden: group.isHidden,
        },
      })
      groupIds.set(group.id, copy.id)
    }

    const typeIds = new Map<string, string>()
    for (const tt of source.ticketTypes) {
      // Belongs to the original event's custom door sales. The copy gets its own on its first one.
      if (tt.id === customDoorTicketTypeId(source.id)) continue
      const copy = await tx.ticketType.create({
        data: {
          eventId: created.id,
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
          groupId: tt.groupId ? groupIds.get(tt.groupId) ?? null : null,
          visibility: tt.visibility,
          accessCode: tt.accessCode,
          scheduledReleaseAt: tt.scheduledReleaseAt,
          promoCodeEligible: tt.promoCodeEligible,
        },
      })
      typeIds.set(tt.id, copy.id)
    }

    // Second pass: "goes on sale after" links, once every copied tier has an id.
    for (const tt of source.ticketTypes) {
      const id = typeIds.get(tt.id)
      const releasesAfterTypeId = tt.releasesAfterTypeId ? typeIds.get(tt.releasesAfterTypeId) : undefined
      if (id && releasesAfterTypeId) await tx.ticketType.update({ where: { id }, data: { releasesAfterTypeId } })
    }

    if (source.performers.length > 0) {
      await tx.eventPerformer.createMany({
        data: source.performers.map((performer) => ({
          eventId: created.id,
          name: performer.name,
          role: performer.role,
          photoUrl: performer.photoUrl,
          linkUrl: performer.linkUrl,
          sortOrder: performer.sortOrder,
        })),
      })
    }

    return created
  }, { timeout: 30_000 })

  return NextResponse.json(newEvent, { status: 201 })
}
