import { NextResponse } from 'next/server'
import { BRAND_KEYS, docToAppContent, loadBrandDoc } from '@/lib/brand-doc'
import { loadExperience } from '@/lib/fiftyfridays/store'
import { brandsWithTickets } from '@/lib/mobile-brand-tiles'
import { publicOrigin } from '@/lib/mobile-url'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The brand tiles on the app Home: name, subtitle and image, from the same editable content. Only brands with tickets on sale now. */
export async function GET() {
  const origin = publicOrigin()
  // The FIFTY FRIDAYS tile appears once the owner goes live.
  const live = (await loadExperience().catch(() => null))?.status === 'live'
  const selling = await brandsWithTickets(origin, live)
  const brands = await Promise.all(
    BRAND_KEYS.filter((key) => selling.has(key)).map(async (key) => {
      const c = docToAppContent(key, await loadBrandDoc(key), origin)
      return { key, name: c.name, tagline: c.tagline, image: c.heroImage }
    }),
  )
  return NextResponse.json({ brands }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}
