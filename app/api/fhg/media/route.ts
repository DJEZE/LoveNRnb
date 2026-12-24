import { NextResponse, type NextRequest } from 'next/server'
import { loadSettings } from '@/lib/fhg/settings'
import { interleave, photosOf } from '@/lib/fhg/library'
import { loadPublicLibrary } from '@/lib/fhg/store'
import { PAGE_SIZE, toPhoto } from '@/lib/fhg/view'

export const runtime = 'nodejs'

/** The next page of gallery photos. Public photos only: same rules as the gallery page. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const { items, albums } = await loadPublicLibrary(await loadSettings())
  const album = q.get('album')
  const found = photosOf(items, { brand: q.get('brand'), city: q.get('city'), year: q.get('year'), album })
  const all = album ? found : interleave(found)
  const offset = Math.max(0, Math.round(Number(q.get('offset')) || 0))
  return NextResponse.json({ total: all.length, photos: all.slice(offset, offset + PAGE_SIZE).map((p) => toPhoto(p, albums)) }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}
