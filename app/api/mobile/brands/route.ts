import { NextResponse } from 'next/server'
import { BRAND_KEYS, docToAppContent, loadBrandDoc } from '@/lib/brand-doc'
import { publicOrigin } from '@/lib/mobile-url'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The four brand tiles on the app Home: name, subtitle and image, from the same editable content. */
export async function GET() {
  const origin = publicOrigin()
  const brands = await Promise.all(
    BRAND_KEYS.map(async (key) => {
      const c = docToAppContent(key, await loadBrandDoc(key), origin)
      return { key, name: c.name, tagline: c.tagline, image: c.heroImage }
    }),
  )
  return NextResponse.json({ brands }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}
