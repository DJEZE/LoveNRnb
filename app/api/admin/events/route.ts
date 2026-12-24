import { notRecurring } from '@/lib/fiftyfridays/config'
import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { longDescriptionError, optionalText, shortDescriptionError } from '@/lib/admin/tickets'
import { formatAgePolicy, parseAgeMinimum } from '@/lib/tickets/age'
import { parseSpotifyTrackUrl } from '@/lib/spotify'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function GET(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const events = await getPrisma().event.findMany({
    where: notRecurring,
    orderBy: { startsAt: 'desc' },
    include: {
      venue: true,
      ticketTypes: { orderBy: { sortOrder: 'asc' } },
      _count: { select: { orders: true, tickets: true } },
    },
  })

  const withRevenue = await Promise.all(events.map(async (event) => {
    const agg = await getPrisma().order.aggregate({
      where: { eventId: event.id, status: 'paid' },
      _sum: { totalCents: true },
    })
    return { ...event, grossRevenueCents: agg._sum.totalCents ?? 0 }
  }))

  return NextResponse.json(withRevenue)
}

export async function POST(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const required = ['name', 'slug', 'venueId', 'startsAt', 'doorsAt', 'status', 'salesMode', 'feeMode']
  for (const key of required) {
    if (!body[key]) return NextResponse.json({ error: `${key} is required` }, { status: 400 })
  }
  const age = parseAgeMinimum(body.ageMinimum ?? body.agePolicy)
  if (!age) return NextResponse.json({ error: 'Age must be 18+ or 21+.' }, { status: 400 })
  const spotify = parseSpotifyTrackUrl('spotifyTrackUrl' in body ? body.spotifyTrackUrl : null)
  if (!spotify.ok) return NextResponse.json({ error: spotify.error }, { status: 400 })

  const description = optionalText(body.description) ?? ''
  const shortError = shortDescriptionError(description)
  if (shortError) return NextResponse.json({ error: shortError }, { status: 400 })
  const longDescription = optionalText(body.longDescription)
  const longError = longDescriptionError(longDescription ?? '')
  if (longError) return NextResponse.json({ error: longError }, { status: 400 })

  const event = await getPrisma().event.create({
    data: {
      name: String(body.name).trim(),
      slug: String(body.slug).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'),
      venueId: String(body.venueId),
      startsAt: new Date(String(body.startsAt)),
      endsAt: body.endsAt ? new Date(String(body.endsAt)) : null,
      doorsAt: new Date(String(body.doorsAt)),
      agePolicy: formatAgePolicy(age),
      ageMinimum: age,
      description,
      longDescription,
      dresscode: body.dresscode ? String(body.dresscode).trim() : null,
      termsAndConditions: body.termsAndConditions ? String(body.termsAndConditions).trim() : null,
      admissionCap: body.admissionCap ? Number(body.admissionCap) : null,
      flyerUrl: body.flyerUrl ? String(body.flyerUrl).trim() : null,
      heroImageUrl: body.heroImageUrl ? String(body.heroImageUrl).trim() : null,
      spotifyTrackUrl: spotify.url,
      status: body.status as never,
      salesMode: body.salesMode as never,
      confirmation: 'unconfirmed',
      feeMode: body.feeMode as never,
      isSample: Boolean(body.isSample),
      brand: ['lovenrnb', 'offthewall', 'collab'].includes(String(body.brand)) ? body.brand as never : 'lovenrnb',
    },
    include: { venue: true, ticketTypes: true },
  })

  return NextResponse.json(event, { status: 201 })
}
