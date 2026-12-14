import { NextRequest, NextResponse } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { BRAND_KEYS, defaultBrandDoc, loadBrandDoc, sanitizeBrandDoc, saveBrandDoc } from '@/lib/brand-doc'
import type { BrandKey } from '@/lib/mobile-events'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function authorize(req: NextRequest) {
  return verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? '')
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  if (!await authorize(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { key } = await params
  if (!BRAND_KEYS.includes(key as BrandKey)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ doc: await loadBrandDoc(key as BrandKey) }, { headers: { 'cache-control': 'no-store' } })
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  if (!await authorize(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { key } = await params
  if (!BRAND_KEYS.includes(key as BrandKey)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const body = await req.json().catch(() => null) as { doc?: unknown; reset?: boolean } | null
  const doc = body?.reset ? defaultBrandDoc(key as BrandKey) : sanitizeBrandDoc(body?.doc)
  if (!doc) return NextResponse.json({ error: 'Some fields are missing or invalid (name, tagline, headline, intro, and image links).' }, { status: 400 })
  try {
    await saveBrandDoc(key as BrandKey, doc)
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'brand_content_save_failed', key, error: error instanceof Error ? error.message : 'save failed' }))
    return NextResponse.json({ error: 'Could not save. The brand_contents table may not exist yet (apply the brand_content migration).' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, doc })
}
