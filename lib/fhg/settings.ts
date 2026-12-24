import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache'
import { getPrisma } from '@/lib/tickets/db'
import { FHG_BRANDS, FHG_SOCIALS, isBrand, isOwner, type BrandSlug, type FhgBrand, type OwnerSlug } from './brands'

/**
 * Everything the admin can change about the Fifty Hospitality website: wording, pictures, order, visibility.
 * One JSON document in brand_contents (key "fhg-site"). No row = the defaults below, so the site works before
 * anyone saves.
 */
export const SETTINGS_KEY = 'fhg-site'
export const SETTINGS_TAG = 'fhg-settings'

export type Link = { label: string; href: string }
export type BrandOverride = { description?: string; logo?: string; cover?: string; video?: string; hidden?: boolean; socials?: Link[] }
export type YoutubeSource = { type: 'channel' | 'playlist'; id: string; brand: OwnerSlug; category: string | null }
export type FhgSettings = {
  hero: { line1: string; line2: string; copy: string; mode: 'auto' | 'video' | 'slideshow'; videoUrl: string | null; posterUrl: string | null; slides: string[] }
  stats: { value: string; label: string }[]
  about: { heading: string; p1: string; p2: string; image: string; mission: string; founderPhoto: string; founderBio1: string; founderBio2: string }
  partnerships: { heading: string; copy: string; audience: string; reach: string; deckUrl: string | null }
  newsletter: { heading: string; copy: string }
  brands: Partial<Record<BrandSlug, BrandOverride>>
  brandOrder: BrandSlug[]
  events: { hidden: string[]; featured: string[] }
  youtubeSources: YoutubeSource[]
  socials: Link[]
  contact: { email: string; phone: string; city: string }
  seo: { title: string; description: string; image: string }
}

export const DEFAULT_SETTINGS: FhgSettings = {
  hero: {
    line1: 'WE CREATE CULTURE.', line2: 'WE CURATE EXPERIENCES.',
    copy: 'An independent entertainment and hospitality company shaping nightlife, live music and cultural experiences.',
    mode: 'auto', videoUrl: '/images/fiftyhospitality/nightlife-loop.mp4', posterUrl: '/images/fiftyhospitality/fridays-01.jpg',
    slides: ['/images/hero-concert.jpg', '/images/fest-jacquees-stage.jpg', '/images/offthewall/past-events/img-08.jpg', '/images/fest-jacquees-jump.jpg', '/images/valentines-dance-floor.webp'],
  },
  stats: [
    { value: '100+', label: 'Events Produced' },
    { value: '75,000+', label: 'Guests Welcomed' },
    { value: '5', label: 'Brands' },
    { value: 'Official', label: 'SXSW 2027 Showcase Presenter' },
  ],
  about: {
    heading: 'BUILT FROM THE CULTURE.',
    p1: 'Founded in Houston, Texas, Fifty Hospitality Group is an independent entertainment company producing festivals, concerts, nightlife and live experiences across the country.',
    p2: 'With over 100 events produced and more than 75,000 guests welcomed, our growing portfolio connects audiences, artists, venues and brands through a shared passion for music and culture.',
    image: '/images/fest-kaash-crowd.jpg',
    mission: 'To connect audiences, artists, venues and brands through live music, nightlife and shared experiences.',
    founderPhoto: '/images/artists/djeze.jpg',
    founderBio1: 'Ugwueze Eze is a Houston based entertainment executive, entrepreneur and DJ, and the founder of Fifty Hospitality Group.',
    founderBio2: 'Through a growing portfolio of music festivals, touring experiences, nightlife concepts and artist driven platforms, Eze has produced over 100 events and welcomed more than 75,000 guests.',
  },
  partnerships: {
    heading: "LET'S BUILD SOMETHING TOGETHER.",
    copy: 'From brand activations and sponsorships to venue partnerships and live entertainment, we create opportunities to connect with culture.',
    audience: '', reach: '', deckUrl: null,
  },
  newsletter: { heading: 'STAY CONNECTED.', copy: 'Updates from the brands you choose. Nothing else.' },
  brands: {},
  brandOrder: FHG_BRANDS.map((b) => b.slug),
  events: { hidden: [], featured: [] },
  youtubeSources: [{ type: 'channel', id: '@lovenrnbfest', brand: 'lovenrnb', category: null }],
  socials: FHG_SOCIALS,
  contact: { email: 'tickets@lovenrnb.com', phone: '', city: 'Houston, Texas' },
  seo: {
    title: 'Fifty Hospitality Group | Festivals, Concerts and Nightlife',
    description: 'Fifty Hospitality Group is a Houston entertainment and hospitality company behind LoveNRnB, OFFTHEWALL, Close Quarterz, DJEZE & Friends and 5IFTY Fridays.',
    image: '/images/brands/5ifty-og.png',
  },
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** A site path or an https URL. Anything else is dropped. */
export function safeUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (!s || s.length > 1000 || /[\s"'<>\\]/.test(s)) return null
  if (s.startsWith('/') && !s.startsWith('//') && !s.includes('..')) return s
  try { return new URL(s).protocol === 'https:' ? s : null } catch { return null }
}
/** Blank text falls back to the default, unless the default is blank too. */
const text = (v: unknown, fallback: string, max = 600) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback)
const links = (v: unknown): Link[] => list(v).map(obj).flatMap((l) => {
  const href = safeUrl(l.href), label = typeof l.label === 'string' ? l.label.trim().slice(0, 40) : ''
  return href?.startsWith('https://') && label ? [{ label, href }] : []
}).slice(0, 10)
const ids = (v: unknown) => [...new Set(list(v).filter((x): x is string => typeof x === 'string' && x.length < 80))].slice(0, 300)

export function sanitizeSettings(input: unknown): FhgSettings {
  const d = DEFAULT_SETTINGS
  const o = obj(input), hero = obj(o.hero), about = obj(o.about), part = obj(o.partnerships), news = obj(o.newsletter), ev = obj(o.events), contact = obj(o.contact), seo = obj(o.seo), brands = obj(o.brands)
  const slides = list(hero.slides).map(safeUrl).filter((x): x is string => !!x).slice(0, 8)
  const stats = list(o.stats).map(obj).flatMap((s) => {
    const value = text(s.value, '', 24), label = text(s.label, '', 60)
    return value && label ? [{ value, label }] : []
  }).slice(0, 6)
  const order = [...new Set(list(o.brandOrder).filter(isBrand))]
  const email = text(contact.email, d.contact.email, 200)
  const out: FhgSettings = {
    hero: {
      line1: text(hero.line1, d.hero.line1, 80), line2: text(hero.line2, d.hero.line2, 80), copy: text(hero.copy, d.hero.copy, 300),
      mode: hero.mode === 'video' || hero.mode === 'slideshow' ? hero.mode : 'auto',
      videoUrl: 'videoUrl' in hero ? safeUrl(hero.videoUrl) : d.hero.videoUrl, posterUrl: safeUrl(hero.posterUrl) ?? d.hero.posterUrl, slides: slides.length ? slides : d.hero.slides,
    },
    stats: stats.length ? stats : d.stats,
    about: {
      heading: text(about.heading, d.about.heading, 80), p1: text(about.p1, d.about.p1, 1200), p2: text(about.p2, d.about.p2, 1200), image: safeUrl(about.image) ?? d.about.image,
      mission: text(about.mission, d.about.mission), founderPhoto: safeUrl(about.founderPhoto) ?? d.about.founderPhoto,
      founderBio1: text(about.founderBio1, d.about.founderBio1, 1200), founderBio2: text(about.founderBio2, d.about.founderBio2, 1200),
    },
    partnerships: { heading: text(part.heading, d.partnerships.heading, 80), copy: text(part.copy, d.partnerships.copy), audience: text(part.audience, '', 2000), reach: text(part.reach, '', 2000), deckUrl: safeUrl(part.deckUrl) },
    newsletter: { heading: text(news.heading, d.newsletter.heading, 80), copy: text(news.copy, d.newsletter.copy, 300) },
    brands: {},
    brandOrder: [...order, ...d.brandOrder.filter((b) => !order.includes(b))],
    events: { hidden: ids(ev.hidden), featured: ids(ev.featured) },
    youtubeSources: Array.isArray(o.youtubeSources) ? o.youtubeSources.map(obj).flatMap((s): YoutubeSource[] => {
      const id = typeof s.id === 'string' ? s.id.trim() : ''
      const type = s.type === 'playlist' ? 'playlist' : 'channel'
      if (!isOwner(s.brand) || !(type === 'playlist' ? /^[\w-]{10,64}$/ : /^(@[\w.-]{2,40}|UC[\w-]{22})$/).test(id)) return []
      return [{ type, id, brand: s.brand, category: typeof s.category === 'string' && s.category ? s.category.slice(0, 40) : null }]
    }).slice(0, 20) : d.youtubeSources,
    socials: 'socials' in o ? links(o.socials) : d.socials,
    contact: { email: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : d.contact.email, phone: text(contact.phone, '', 40), city: text(contact.city, d.contact.city, 80) },
    seo: { title: text(seo.title, d.seo.title, 120), description: text(seo.description, d.seo.description, 320), image: safeUrl(seo.image) ?? d.seo.image },
  }
  for (const b of FHG_BRANDS) {
    if (!(b.slug in brands)) continue
    const x = obj(brands[b.slug])
    const r: BrandOverride = {}
    const description = text(x.description, '', 600); if (description && description !== b.description) r.description = description
    const logo = safeUrl(x.logo); if (logo) r.logo = logo
    const cover = safeUrl(x.cover); if (cover) r.cover = cover
    const video = safeUrl(x.video); if (video) r.video = video
    if (x.hidden === true) r.hidden = true
    const socials = links(x.socials); if (socials.length) r.socials = socials
    out.brands[b.slug] = r
  }
  return out
}

const SAVE_VERSION = 2
/** A save made before TikTok was added holds a copy of the old one-link list. Newer saves are marked, so removing a link in admin sticks. */
export function upgradeSaved(saved: unknown): unknown {
  const o = obj(saved), socials = links(o.socials)
  return o.v !== SAVE_VERSION && socials.length === 1 && socials[0].href.replace(/\/$/, '') === FHG_SOCIALS[0].href ? { ...o, socials: FHG_SOCIALS } : saved
}

const readRow = unstable_cache(async (): Promise<unknown> => (await getPrisma().brandContent.findUnique({ where: { brandKey: SETTINGS_KEY }, select: { data: true } }))?.data ?? null,
  ['fhg-settings'], { revalidate: 60, tags: [SETTINGS_TAG] })

export async function loadSettings(): Promise<FhgSettings> {
  try { return sanitizeSettings(upgradeSaved(await readRow())) } catch { return sanitizeSettings(null) }
}

/** Uncached, so an admin always edits the latest version. Throws when the database is unreachable. */
export async function loadSettingsFresh(): Promise<FhgSettings> {
  return sanitizeSettings(upgradeSaved((await getPrisma().brandContent.findUnique({ where: { brandKey: SETTINGS_KEY }, select: { data: true } }))?.data))
}

export async function saveSettings(next: unknown): Promise<void> {
  const data = { ...JSON.parse(JSON.stringify(sanitizeSettings(next))), v: SAVE_VERSION }
  await getPrisma().brandContent.upsert({ where: { brandKey: SETTINGS_KEY }, create: { brandKey: SETTINGS_KEY, data }, update: { data } })
  refreshSite()
}

export function refreshSite(): void {
  try {
    revalidateTag(SETTINGS_TAG)
    revalidateTag('fhg-media')
    revalidatePath('/fiftyhospitality', 'layout')
  } catch { /* outside a request (scripts, tests) */ }
}

/** A brand with the admin's changes applied. */
export type SiteBrand = FhgBrand & { video: string | null; hidden: boolean }
export function siteBrands(s: FhgSettings, includeHidden = false): SiteBrand[] {
  return s.brandOrder.map((slug) => {
    const b = FHG_BRANDS.find((x) => x.slug === slug)!
    const o = s.brands[slug] ?? {}
    return {
      ...b, description: o.description ?? b.description, tagline: o.description ? undefined : b.tagline, cover: o.cover ?? b.cover, ...(o.cover ? { coverPosition: undefined } : {}),
      logo: o.logo ? { src: o.logo, w: 1200, h: 700 } : b.logo, socials: o.socials ?? b.socials, video: o.video ?? (slug === 'fifty-fridays' ? DEFAULT_SETTINGS.hero.videoUrl : null), hidden: o.hidden === true,
    }
  }).filter((b) => includeHidden || !b.hidden)
}
