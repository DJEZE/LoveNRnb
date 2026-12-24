/** Fifty Hospitality Group's five brands. No database code, so browser components can import it. */

export type BrandSlug = 'lovenrnb' | 'offthewall' | 'closequarterz' | 'djeze-and-friends' | 'fifty-fridays'
/** The parent company can own photos and host events, but is never shown as a sixth brand. */
export type OwnerSlug = BrandSlug | 'fifty-hospitality'

/** Where the artwork sits inside its file, so empty margins can be hidden without editing the logo. */
export type Logo = { src: string; w: number; h: number; box?: [number, number, number, number] }

export type FhgBrand = {
  slug: BrandSlug
  name: string
  description: string
  /** Shown on the brand's own page only, in place of the description. */
  tagline?: string
  logo: Logo
  accent: string
  /** null = no event photo of this brand exists yet, so the page uses what is there. */
  cover: string | null
  coverAlt: string
  coverPosition?: string
  /** event_hosts slugs */
  hosts: string[]
  /** brand_content site */
  contentSite: string | null
  officialUrl: string | null
  officialLabel: string
  socials: { label: string; href: string }[]
}

const SITE = 'https://www.lovenrnb.com'
export const FHG_BASE = '/fiftyhospitality'
export const FHG_ORIGIN = 'https://fiftyhospitality.com'
export const TICKETS = SITE

export const FHG_BRANDS: readonly FhgBrand[] = [
  {
    slug: 'lovenrnb', name: 'LoveNRnB',
    description: 'A celebration of R&B culture through festivals, concerts, touring experiences and unforgettable nights.',
    logo: { src: '/images/lovenrnb-logo.png', w: 634, h: 573 }, accent: '#E0212B',
    cover: '/images/hero-concert.jpg', coverAlt: 'Artist facing a crowd holding up phone lights at LoveNRnB Fest 2026',
    hosts: ['lovenrnb'], contentSite: 'lovenrnb', officialUrl: SITE, officialLabel: 'lovenrnb.com',
    socials: [
      { label: 'Instagram', href: 'https://www.instagram.com/lovenrnbfest' },
      { label: 'TikTok', href: 'https://www.tiktok.com/@lovenrnbfest' },
      { label: 'YouTube', href: 'https://www.youtube.com/@lovenrnbfest' },
    ],
  },
  {
    slug: 'offthewall', name: 'OFFTHEWALL',
    description: 'A high energy, multigenre party experience bringing together music, movement and nightlife.',
    logo: { src: '/images/offthewall-logo.png', w: 4000, h: 4000, box: [567, 1188, 3512, 2723] }, accent: '#D946EF',
    cover: '/images/offthewall/past-events/img-08.jpg', coverAlt: 'Guests at an OFFTHEWALL party',
    hosts: ['off-the-wall'], contentSite: 'offthewall', officialUrl: `${SITE}/offthewall`, officialLabel: 'OFFTHEWALL website',
    socials: [{ label: 'Instagram', href: 'https://www.instagram.com/offthewallexperience' }],
  },
  {
    slug: 'closequarterz', name: 'Close Quarterz',
    description: 'An intimate music platform featuring artist performances, DJ sessions and curated musical experiences.',
    logo: { src: '/images/cq-logo.png', w: 5812, h: 4000, box: [999, 1074, 4608, 2926] }, accent: '#C8CDD4',
    cover: null, coverAlt: 'A Close Quarterz session',
    hosts: ['closequarterz'], contentSite: 'closequarterz', officialUrl: `${SITE}/closequarterz`, officialLabel: 'Close Quarterz website',
    socials: [{ label: 'YouTube', href: 'https://www.youtube.com/@closequarterz1' }],
  },
  {
    slug: 'djeze-and-friends', name: 'DJEZE & Friends',
    description: 'A curated party experience led by DJEZE, bringing together guest DJs, special appearances and a community that comes to dance.',
    logo: { src: '/images/sponsors/DJEZELogo.png', w: 1866, h: 1866, box: [435, 504, 1400, 1220] }, accent: '#C9CED6',
    cover: '/images/artists/djeze.jpg', coverAlt: 'DJEZE', coverPosition: '50% 18%',
    hosts: ['djeze-and-friends'], contentSite: 'djeze', officialUrl: `${SITE}/djeze/djeze-and-friends`, officialLabel: 'DJEZE & Friends website',
    socials: [{ label: 'Instagram', href: 'https://www.instagram.com/djeze__' }],
  },
  {
    slug: 'fifty-fridays', name: '5IFTY Fridays',
    description: 'Our recurring weekly nightlife experience featuring DJs, VIP sections, birthday celebrations, special guests and premium hospitality.',
    tagline: 'Houston’s Friday night destination. Curated sounds, VIP experiences, unforgettable celebrations and special guests. Every Friday at Supreme.',
    logo: { src: '/images/brands/5ifty-fridays-logo-clear.webp', w: 1536, h: 1024, box: [90, 152, 1441, 946] }, accent: '#F3062D',
    cover: '/images/fiftyhospitality/fridays-01.jpg', coverAlt: 'Sparklers in the crowd at Supreme in Houston', coverPosition: '50% 45%',
    hosts: ['fifty-fridays'], contentSite: null, officialUrl: `${FHG_ORIGIN}/fiftyfridays`, officialLabel: '5IFTY Fridays bookings',
    socials: [{ label: 'Instagram', href: 'https://www.instagram.com/fiftyfridays' }],
  },
]

export const OWNER_SLUGS = [...FHG_BRANDS.map((b) => b.slug), 'fifty-hospitality'] as OwnerSlug[]
export const isOwner = (v: unknown): v is OwnerSlug => typeof v === 'string' && (OWNER_SLUGS as string[]).includes(v)
export const isBrand = (v: unknown): v is BrandSlug => FHG_BRANDS.some((b) => b.slug === v)
export const ownerName = (slug: string): string => FHG_BRANDS.find((b) => b.slug === slug)?.name ?? 'Fifty Hospitality Group'

/** event_hosts slug or id → brand. */
export function ownerForHost(slug: string): OwnerSlug | null {
  if (slug === 'fifty-hospitality') return 'fifty-hospitality'
  return FHG_BRANDS.find((b) => b.hosts.includes(slug))?.slug ?? null
}
/** Website-content site → brand. */
export function ownerForSite(site: string): OwnerSlug | null {
  if (site === 'fiftyhospitality') return 'fifty-hospitality'
  return FHG_BRANDS.find((b) => b.contentSite === site)?.slug ?? null
}

export const VIDEO_CATEGORIES = ['festival_recap', 'event_recap', 'artist_session', 'dj_set', 'performance', 'behind_the_scenes', 'tour'] as const
export type VideoCategory = (typeof VIDEO_CATEGORIES)[number]
export const VIDEO_CATEGORY_LABEL: Record<VideoCategory, string> = {
  festival_recap: 'Festival Recap', event_recap: 'Event Recap', artist_session: 'Artist Session', dj_set: 'DJ Set',
  performance: 'Performance', behind_the_scenes: 'Behind The Scenes', tour: 'Tour',
}

export const FHG_SOCIALS = [
  { label: 'Instagram', href: 'https://www.instagram.com/fiftyhospitality' },
  { label: 'TikTok', href: 'https://www.tiktok.com/@fiftyhospitality' },
]
export const DJEZE_SITE = `${SITE}/djeze`
