import { revalidatePath, revalidateTag } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import { bearerAuthorized } from '@/lib/security/compare'
import { recentlyReleasedSlugs } from '@/lib/tickets/auto-release'
import { getPrisma } from '@/lib/tickets/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Long enough that one missed run is made up by the next. */
const WINDOW_MS = 11 * 60 * 1000

/** Rebuilds the saved pages right after a scheduled ticket is released. It changes no ticket: the release itself is decided by the clock on every read. */
export async function GET(req: NextRequest) {
  if (!bearerAuthorized(req.headers.get('authorization'), process.env.CRON_SECRET)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const slugs = await recentlyReleasedSlugs(getPrisma(), new Date(), WINDOW_MS)
  if (slugs.length > 0) {
    // Every page that lists events reads them through these two tags, so this refreshes those pages too.
    revalidateTag('public-events')
    revalidateTag('public-event-by-slug')
    for (const slug of slugs) revalidatePath(`/e/${slug}`)
  }
  return NextResponse.json({ ok: true, released: slugs.length })
}
