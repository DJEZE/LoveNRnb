import { NextRequest, NextResponse } from 'next/server'
import { guestlistOffset, loadPublicGuestlist, publicGuestlistBody } from '@/lib/tickets/guestlist'

export const runtime = 'nodejs'
export const revalidate = 30

const cacheControl = 'public, s-maxage=30, stale-while-revalidate=60'

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const offset = guestlistOffset(req.nextUrl.searchParams.get('offset'))
  const guestlist = await loadPublicGuestlist(slug, offset)
  if (!guestlist) {
    return NextResponse.json(null, { status: 404, headers: { 'cache-control': cacheControl } })
  }
  return NextResponse.json(publicGuestlistBody(guestlist), {
    headers: { 'cache-control': cacheControl },
  })
}
