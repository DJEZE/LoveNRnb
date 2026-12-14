import { NextRequest, NextResponse } from 'next/server'
import { guestlistOffset, getPublicGuestlist } from '@/lib/tickets/guestlist'

// Read-only. Wraps the exact website logic (lib/tickets/guestlist.ts): same going count, same
// display count ("7" under 10, "12+" from 10 up), same people, order and privacy rules
// (first name + last initial, https photos only, opted-out fans left out). No emails, phones or orders.
// Same cache window as /api/events/[slug]/guestlist.
export const runtime = 'nodejs'
export const revalidate = 30

const cacheControl = 'public, s-maxage=30, stale-while-revalidate=60'

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const offset = guestlistOffset(req.nextUrl.searchParams.get('offset'))
  let guestlist = null
  try {
    guestlist = await getPublicGuestlist(slug, offset)
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'mobile_guestlist_unavailable', error: error instanceof Error ? error.message : 'guestlist failed' }))
  }
  // Switch off, unknown event, or nobody going: the website hides the card, so enabled is false here.
  return NextResponse.json(
    guestlist && guestlist.count >= 1
      ? {
          enabled: true,
          count: guestlist.count,
          displayCount: guestlist.displayCount,
          people: guestlist.people.map((p) => ({ name: p.name, imageUrl: p.imageUrl })),
          more: guestlist.more,
        }
      : { enabled: false, count: 0, displayCount: '0', people: [], more: 0 },
    { headers: { 'cache-control': cacheControl } },
  )
}
