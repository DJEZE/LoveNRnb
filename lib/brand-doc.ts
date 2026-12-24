import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache'
import { getPrisma } from '@/lib/tickets/db'
import { BRAND_KEYS, brandContent, type BrandBlock, type BrandContent } from '@/lib/mobile-brands'
import type { BrandKey } from '@/lib/mobile-events'

/**
 * Editable brand page content. One JSON document per brand, stored in `brand_contents`.
 * The built-in content in lib/mobile-brands.ts is the fallback when there is no row (or the table is
 * missing), so nothing changes until an admin saves. The website pages and /api/mobile/brands/[key]
 * both read through loadBrandDoc.
 *
 * Text rules: a `\n` inside a title/headline is a line break on the website (and a space in the app).
 * `titleAccent` / `headlineAccent` is the gold (or OffTheWall pink) last line on the website.
 */
export type DocImage = { src: string; alt?: string }
export type DocItem = { label: string; value?: string; sub?: string; badge?: string }
export type DocBlock = {
  id: string
  kicker?: string
  /** Extra chip text shown with the kicker (e.g. date and venue). The app appends it to the kicker. */
  badge?: string
  title?: string
  titleAccent?: string
  paragraphs?: string[]
  items?: DocItem[]
  chips?: string[]
  metrics?: { value: string; label: string }[]
  /** Ordered photos with alt text. Site paths ("/images/…") or full https URLs. */
  images?: DocImage[]
  image?: DocImage
  link?: { label: string; href: string }
}
export type BrandDoc = {
  name: string
  tagline: string
  headline: string
  headlineAccent?: string
  /** App-only headline when it differs from the website's (OffTheWall). */
  appHeadline?: string
  intro: string
  heroImage: string | null
  heroAlt?: string
  blocks: DocBlock[]
}

export const BRAND_TAG = 'brand-content'
const WEBSITE_PATHS: Record<BrandKey, string[]> = {
  live: ['/live'],
  fest: ['/fest'],
  offthewall: ['/offthewall', '/offthewall/recap'],
  closequarterz: ['/closequarterz'],
  baldkittyfridays: ['/djeze/djeze-and-friends'],
  fiftyfridays: [],
}

// Website headings that end in an accent line, by brand and block id.
const HEADLINE_ACCENT: Partial<Record<BrandKey, [string, string]>> = {
  live: ['The Concert', 'Party Experience.'],
  fest: ['The Houston', 'R&B Festival.'],
  offthewall: ['Too Much Swag.', 'Never Too Cool To Dance.'],
}
const TITLE_ACCENT: Record<string, [string, string]> = {
  'fest:recap': ['Houston, Y’all', 'Showed Out.'],
  'fest:next': ['Fest', '2027.'],
}

function relative(url: string | null | undefined): string | null {
  if (!url) return null
  return url
}

/** The built-in content as an editable document (site-relative image paths). */
export function defaultBrandDoc(key: BrandKey): BrandDoc {
  const c = brandContent(key, '')
  const accent = HEADLINE_ACCENT[key]
  const blocks: DocBlock[] = c.blocks.map((b) => {
    const { images, gallery, ...rest } = b
    const out: DocBlock = { ...rest, images: undefined }
    const list = images ?? gallery?.map((g) => g.src)
    if (list?.length) out.images = list.map((src, i) => ({ src, alt: altFor(key, b.id, i) }))
    const t = TITLE_ACCENT[`${key}:${b.id}`]
    if (t) { out.title = t[0]; out.titleAccent = t[1] }
    if (key === 'fest' && b.id === 'recap') {
      out.kicker = '2026 Recap'
      out.badge = 'November 21, 2026 · Rich’s Houston'
    }
    if (key === 'live' && b.id === 'sxsw') out.title = 'LoveNRnB\nat SXSW 2027'
    if (b.id.startsWith('recap-')) {
      // Website recap page: title + subtitle. The app shows "Recap · title · subtitle".
      const parts = (b.kicker ?? '').split(' · ')
      out.title = parts[1]
      out.kicker = parts[2]
    }
    return JSON.parse(JSON.stringify(out)) as DocBlock
  })
  return JSON.parse(JSON.stringify({
    name: c.name,
    tagline: c.tagline,
    headline: accent ? accent[0] : c.headline,
    headlineAccent: accent ? accent[1] : undefined,
    appHeadline: key === 'offthewall' ? c.headline : undefined,
    intro: c.intro,
    heroImage: relative(c.heroImage),
    heroAlt: c.name,
    blocks,
  })) as BrandDoc
}

function altFor(key: BrandKey, blockId: string, i: number): string {
  if (key === 'fest') {
    return [
      'Jacquees performing at LoveNRnB Fest 2026', 'Jacquees on stage at LoveNRnB Fest 2026', 'Jacquees on stage at LoveNRnB Fest 2026',
      'Kaash Paige in the crowd', 'Sunnyside & Carro performing', 'Fans at LoveNRnB Fest 2026',
      'elMusico Tequila Blanco at LoveNRnB Fest 2026', 'LoveNRnB Fest 2026 crowd',
    ][i] ?? 'LoveNRnB Fest 2026'
  }
  if (key === 'live' && blockId === 'sxsw') return 'SXSW'
  return `OffTheWall recap ${i + 1}`
}

const str = (v: unknown, max = 4000): string | undefined => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined)
const arr = <T>(v: unknown, map: (x: unknown) => T | null, max: number): T[] =>
  Array.isArray(v) ? v.slice(0, max).map(map).filter((x): x is T => x !== null) : []
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)

/** Safe image reference: a site path or an https URL. */
export function safeImageSrc(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (s.length === 0 || s.length > 600) return null
  if (s.startsWith('/') && !s.startsWith('//') && !s.includes('..')) return s
  try {
    const u = new URL(s)
    return u.protocol === 'https:' ? u.toString() : null
  } catch { return null }
}

const image = (v: unknown): DocImage | null => {
  const o = obj(v)
  const src = o ? safeImageSrc(o.src) : null
  return o && src ? { src, ...(str(o.alt, 200) ? { alt: str(o.alt, 200) } : {}) } : null
}

/** Validates and cleans admin input. Returns null when it is not a usable document. */
export function sanitizeBrandDoc(input: unknown): BrandDoc | null {
  const o = obj(input)
  if (!o) return null
  const name = str(o.name, 120), tagline = str(o.tagline, 200), headline = str(o.headline, 200), intro = str(o.intro, 2000)
  if (!name || !tagline || !headline || !intro) return null
  const blocks = arr(o.blocks, (b): DocBlock | null => {
    const x = obj(b)
    const id = x ? str(x.id, 60) : undefined
    if (!x || !id || !/^[a-z0-9-]+$/i.test(id)) return null
    const block: DocBlock = { id }
    const kicker = str(x.kicker, 200); if (kicker) block.kicker = kicker
    const badge = str(x.badge, 200); if (badge) block.badge = badge
    const title = str(x.title, 200); if (title) block.title = title
    const accent = str(x.titleAccent, 200); if (accent) block.titleAccent = accent
    const paragraphs = arr(x.paragraphs, (p) => str(p, 3000) ?? null, 20); if (paragraphs.length) block.paragraphs = paragraphs
    const items = arr(x.items, (it): DocItem | null => {
      const i = obj(it); const label = i ? str(i.label, 200) : undefined
      if (!i || !label) return null
      return { label, ...(str(i.value, 300) ? { value: str(i.value, 300) } : {}), ...(str(i.sub, 600) ? { sub: str(i.sub, 600) } : {}), ...(str(i.badge, 100) ? { badge: str(i.badge, 100) } : {}) }
    }, 40); if (items.length) block.items = items
    const chips = arr(x.chips, (c) => str(c, 80) ?? null, 20); if (chips.length) block.chips = chips
    const metrics = arr(x.metrics, (m) => {
      const mm = obj(m); const value = mm ? str(mm.value, 40) : undefined; const label = mm ? str(mm.label, 80) : undefined
      return value && label ? { value, label } : null
    }, 12); if (metrics.length) block.metrics = metrics
    const images = arr(x.images, image, 100); if (images.length) block.images = images
    const one = image(x.image); if (one) block.image = one
    const l = obj(x.link); const href = l ? str(l.href, 500) : undefined
    if (l && href && str(l.label, 100) && (/^https:\/\//.test(href) || href.startsWith('/') || href.startsWith('mailto:'))) block.link = { label: str(l.label, 100)!, href }
    return block
  }, 40)
  const heroImage = o.heroImage === null || o.heroImage === '' ? null : safeImageSrc(o.heroImage)
  if (o.heroImage && !heroImage) return null
  return {
    name, tagline, headline,
    ...(str(o.headlineAccent, 200) ? { headlineAccent: str(o.headlineAccent, 200) } : {}),
    ...(str(o.appHeadline, 200) ? { appHeadline: str(o.appHeadline, 200) } : {}),
    intro, heroImage,
    ...(str(o.heroAlt, 200) ? { heroAlt: str(o.heroAlt, 200) } : {}),
    blocks,
  }
}

const readRow = unstable_cache(
  async (key: string): Promise<unknown | null> => {
    const row = await getPrisma().brandContent.findUnique({ where: { brandKey: key }, select: { data: true } })
    return row?.data ?? null
  },
  ['brand-content-row'],
  { revalidate: 60, tags: [BRAND_TAG] },
)

/** The saved document, or the built-in default when there is no row, it is invalid, or the table is missing. */
export async function loadBrandDoc(key: BrandKey): Promise<BrandDoc> {
  try {
    const saved = sanitizeBrandDoc(await readRow(key))
    if (saved) return saved
  } catch (error) {
    console.error(JSON.stringify({ level: 'warn', msg: 'brand_content_fallback', key, error: error instanceof Error ? error.message : 'read failed' }))
  }
  return defaultBrandDoc(key)
}

/** The website has always used straight apostrophes; the app copy uses curly ones. Same doc, website glyphs. */
export async function loadWebBrandDoc(key: BrandKey): Promise<BrandDoc> {
  const doc = await loadBrandDoc(key)
  return JSON.parse(JSON.stringify(doc).replace(/’/g, "'")) as BrandDoc
}

export async function saveBrandDoc(key: BrandKey, doc: BrandDoc): Promise<void> {
  const data = JSON.parse(JSON.stringify(doc))
  await getPrisma().brandContent.upsert({
    where: { brandKey: key },
    create: { brandKey: key, data },
    update: { data },
  })
  bustBrandCache(key)
}

/** Drop the short cache and the website pages so the change shows within a minute. */
export function bustBrandCache(key: BrandKey): void {
  try {
    revalidateTag(BRAND_TAG)
    for (const path of WEBSITE_PATHS[key]) revalidatePath(path)
    revalidatePath(`/api/mobile/brands/${key}`)
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'brand_cache_bust_failed', error: error instanceof Error ? error.message : 'failed' }))
  }
}

export { BRAND_KEYS }

const abs = (src: string, origin: string) => (src.startsWith('/') ? `${origin}${src}` : src)
const flat = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim()

/** Same response shape the app already reads (BrandContent), built from the document. */
export function docToAppContent(key: BrandKey, doc: BrandDoc, origin: string): BrandContent {
  const blocks: BrandBlock[] = doc.blocks.map((b) => {
    const out: BrandBlock = { id: b.id }
    const isRecapGroup = b.id.startsWith('recap-')
    if (isRecapGroup) {
      out.kicker = ['Recap', b.title, b.kicker].filter(Boolean).join(' · ')
    } else {
      const kicker = [b.kicker, b.badge].filter(Boolean).join(' · ')
      if (kicker) out.kicker = kicker
      const title = [b.title && flat(b.title), b.titleAccent && flat(b.titleAccent)].filter(Boolean).join(' ')
      if (title) out.title = title
    }
    if (b.paragraphs) out.paragraphs = b.paragraphs
    if (b.items) out.items = b.items
    if (b.chips) out.chips = b.chips
    if (b.metrics) out.metrics = b.metrics
    const images = [...(b.images ?? []), ...(b.image ? [b.image] : [])]
    if (images.length) out.images = images.map((i) => abs(i.src, origin))
    return out
  })
  return {
    key,
    name: doc.name,
    tagline: doc.tagline,
    headline: doc.appHeadline ?? flat([doc.headline, doc.headlineAccent].filter(Boolean).join(' ')),
    intro: doc.intro,
    heroImage: doc.heroImage ? abs(doc.heroImage, origin) : null,
    blocks,
  }
}

export function blockById(doc: BrandDoc, id: string): DocBlock | undefined {
  return doc.blocks.find((b) => b.id === id)
}
