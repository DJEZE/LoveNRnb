import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function auth(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  return verifySession(token)
}

export async function GET(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const venues = await getPrisma().venue.findMany({ orderBy: { name: 'asc' } })
  return NextResponse.json(venues)
}

export async function POST(req: NextRequest) {
  if (!await auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null) as {
    name?: string
    address?: string
    city?: string
    state?: string
    postalCode?: string
    timezone?: string
    internalNotes?: string
  } | null

  if (!body?.name || !body.address || !body.city || !body.state || !body.postalCode || !body.timezone) {
    return NextResponse.json({ error: 'name, address, city, state, postalCode, timezone are required' }, { status: 400 })
  }

  const venue = await getPrisma().venue.create({
    data: {
      name: body.name.trim(),
      address: body.address.trim(),
      city: body.city.trim(),
      state: body.state.trim(),
      postalCode: body.postalCode.trim(),
      timezone: body.timezone.trim(),
      internalNotes: body.internalNotes?.trim() ?? null,
    },
  })

  return NextResponse.json(venue, { status: 201 })
}
