/** FIFTY FRIDAYS facts and defaults. No database or server code, so browser components can import it. */

export const FF = {
  id: 'exp_fifty_fridays',
  slug: 'fiftyfridays',
  name: 'FIFTY FRIDAYS',
  organization: 'Fifty Hospitality',
  hostId: 'host_fifty_fridays',
  hostName: 'FIFTY FRIDAYS by Fifty Hospitality',
  timeZone: 'America/Chicago',
  startDate: '2027-01-22',
  bookingWeeks: 4,
  venue: { name: 'Supreme', address: '1515 Pease St', city: 'Houston', state: 'TX', postalCode: '77002' },
  agePolicy: '18+ to enter, 21+ to drink. Valid ID required.',
  instagram: { handle: '@fiftyfridays', href: 'https://www.instagram.com/fiftyfridays' },
  venueInstagram: { handle: '@supreme_htx', href: 'https://www.instagram.com/supreme_htx' },
  logo: '/images/brands/5ifty-fridays-logo.png',
  parentLogo: '/images/brands/5ifty-logo-white.png',
  supportEmail: 'tickets@lovenrnb.com',
} as const

/** Internal event records for each Friday share this slug prefix. Public lists and the main admin leave them out. */
export const FF_EVENT_PREFIX = 'fiftyfridays-'
export const isFiftyFridaysSlug = (slug: string) => slug.startsWith(FF_EVENT_PREFIX)
/** Prisma filter: everything except the internal Friday records. */
export const notRecurring = { NOT: { slug: { startsWith: FF_EVENT_PREFIX } } }

export type Tone = 'blue' | 'orange' | 'purple' | 'green'
export const TONES: Record<Tone, { bottles: number; fill: string; label: string }> = {
  blue: { bottles: 2, fill: '#1FD3E6', label: '2 bottle minimum' },
  orange: { bottles: 3, fill: '#FF9320', label: '3 bottle minimum' },
  purple: { bottles: 4, fill: '#A93CF5', label: '4 bottle minimum' },
  green: { bottles: 5, fill: '#6BDD1F', label: '5 bottle minimum' },
}

export type PlanSection = { code: string; tone: Tone; x: number; y: number; w: number; h: number; open: 'up' | 'down' | 'left' | 'right' }
const s = (code: string, tone: Tone, x: number, y: number, w: number, h: number, open: PlanSection['open']): PlanSection => ({ code, tone, x, y, w, h, open })

/** Traced from the official Supreme floor plan, in that image's pixels (1054 wide). `open` is the side you walk in. */
export const PLAN_SECTIONS: PlanSection[] = [
  s('1', 'blue', 379, 488, 84, 49, 'down'), s('2', 'blue', 467, 488, 84, 49, 'down'), s('3', 'blue', 554, 488, 83, 49, 'down'), s('4', 'blue', 640, 488, 84, 49, 'down'),
  s('5', 'blue', 428, 569, 89, 50, 'down'), s('6', 'blue', 520, 569, 92, 50, 'down'), s('7', 'blue', 615, 569, 88, 50, 'down'),
  s('8', 'blue', 707, 650, 59, 79, 'left'), s('9', 'orange', 520, 648, 92, 49, 'down'), s('10', 'orange', 376, 650, 63, 80, 'right'),
  s('11', 'blue', 707, 733, 59, 77, 'left'), s('12', 'orange', 520, 760, 92, 50, 'up'), s('13', 'orange', 376, 734, 63, 76, 'right'),
  s('14', 'blue', 707, 903, 59, 78, 'left'), s('15', 'orange', 520, 901, 92, 49, 'down'), s('16', 'orange', 376, 903, 63, 78, 'right'),
  s('17', 'blue', 707, 985, 59, 76, 'left'), s('18', 'orange', 520, 1010, 92, 51, 'up'), s('19', 'orange', 376, 985, 63, 76, 'right'),
  s('20', 'blue', 610, 1095, 93, 49, 'up'), s('21', 'blue', 514, 1095, 93, 49, 'up'), s('22', 'blue', 416, 1095, 94, 49, 'up'),
  s('23', 'blue', 658, 1176, 96, 49, 'up'), s('24', 'blue', 560, 1176, 94, 49, 'up'), s('25', 'blue', 465, 1176, 92, 49, 'up'), s('26', 'blue', 368, 1176, 93, 49, 'up'),
  s('S1', 'green', 158, 952, 71, 127, 'right'), s('S2', 'green', 158, 642, 71, 120, 'right'),
  s('S3', 'purple', 276, 947, 59, 80, 'right'), s('S4', 'purple', 276, 867, 59, 77, 'right'), s('S5', 'purple', 276, 787, 59, 78, 'right'), s('S6', 'purple', 276, 705, 59, 79, 'right'),
]
export const PLAN_BY_CODE = new Map(PLAN_SECTIONS.map((p) => [p.code, p]))
export const PLAN_VIEWBOX = { x: 118, y: 466, w: 806, h: 776 }

export const OCCASIONS = ['Birthday', 'Anniversary', 'Graduation', 'Bachelor / Bachelorette', 'Other celebration'] as const

export type AdmissionTemplate = {
  key: string
  name: string
  /** null = the price has not been approved, so it is not on sale anywhere. */
  priceCents: number | null
  cap: number
  /** "23:30" venue time: scans stop after this minute. null = all night. */
  validUntil: string | null
  /** Public tickets are sold on the page. Staff tickets are only given out from the portal. */
  audience: 'public' | 'staff'
  eligibility: string
}

export const TARGETS = { paidSections: 17, sectionBarCents: 1_200_000, promoters: 10, promoterSections: 2, promoterRsvps: 15, promoterCelebrations: 1 }
export type Targets = typeof TARGETS

export type SessionSettings = {
  targets: Targets
  /** Link to the venue's bottle menu. Empty = not shown. */
  bottleMenuUrl: string | null
  doors: string
  close: string
  admissions: AdmissionTemplate[]
  sectionFeeCents: number
  sectionGuests: number
  blockedSections: string[]
  celebration: {
    enabled: boolean
    sections: string[]
    /** Complimentary sections per Friday. null = every eligible section. */
    weeklyLimit: number | null
    requireApproval: boolean
    minParty: number
    arriveBy: string | null
    cancellation: string
    noShow: string
  }
  /** Per-Friday extras, empty in the template. */
  title: string
  guests: string
  flyerUrl: string | null
}

/** The owner's section. Never sold, whatever the settings say. */
export const OWNER_SECTIONS: readonly string[] = ['S5']
export const LADIES_KEY = 'ladies'

export const DEFAULT_SETTINGS: SessionSettings = {
  targets: TARGETS,
  bottleMenuUrl: null,
  doors: '22:00',
  close: '02:00',
  admissions: [
    { key: LADIES_KEY, name: 'Ladies Free RSVP', priceCents: 0, cap: 150, validUntil: '23:30', audience: 'public', eligibility: 'Ladies 18+. One RSVP per person. Entry is subject to capacity and venue policy.' },
    { key: 'early', name: 'Early Bird Admission', priceCents: null, cap: 100, validUntil: null, audience: 'public', eligibility: '18+ with valid ID.' },
    { key: 'ga', name: 'General Admission', priceCents: null, cap: 200, validUntil: null, audience: 'public', eligibility: '18+ with valid ID.' },
    { key: 'late', name: 'Late Admission', priceCents: null, cap: 100, validUntil: null, audience: 'public', eligibility: '18+ with valid ID.' },
    { key: 'occasion', name: 'Special Occasion Admission', priceCents: null, cap: 50, validUntil: null, audience: 'public', eligibility: '18+ with valid ID.' },
    { key: 'guestlist', name: 'Promoter Guestlist', priceCents: 0, cap: 150, validUntil: '23:30', audience: 'staff', eligibility: '18+ with valid ID.' },
    { key: 'comp', name: 'Complimentary Admission', priceCents: 0, cap: 50, validUntil: null, audience: 'staff', eligibility: '18+ with valid ID.' },
  ],
  sectionFeeCents: 10_000,
  sectionGuests: 10,
  blockedSections: [...OWNER_SECTIONS],
  celebration: {
    enabled: true,
    sections: PLAN_SECTIONS.filter((p) => p.tone === 'blue').map((p) => p.code),
    weeklyLimit: null,
    requireApproval: true,
    minParty: 1,
    arriveBy: null,
    cancellation: '',
    noShow: '',
  },
  title: '',
  guests: '',
  flyerUrl: null,
}

const HM = /^([01]\d|2[0-3]):[0-5]\d$/
const time = (v: unknown, fallback: string) => (typeof v === 'string' && HM.test(v) ? v : fallback)
const int = (v: unknown, fallback: number, min: number, max: number) => {
  const n = typeof v === 'number' ? v : Number.NaN
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Stored or submitted settings, made safe. Anything missing or odd falls back to the default. */
export function parseSettings(raw: unknown): SessionSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<SessionSettings>
  const d = DEFAULT_SETTINGS
  const c = (r.celebration ?? {}) as Partial<SessionSettings['celebration']>
  const byKey = new Map((Array.isArray(r.admissions) ? r.admissions : []).map((a) => [a?.key, a]))
  const codes = (v: unknown, fallback: string[]) => (Array.isArray(v) ? v.filter((x): x is string => PLAN_BY_CODE.has(x as string)) : fallback)
  const link = (v: unknown) => (typeof v === 'string' && /^(https:\/\/|\/images\/)/.test(v) ? v.slice(0, 1000) : null)
  const t = (r.targets ?? {}) as Partial<Targets>
  return {
    targets: Object.fromEntries(Object.entries(TARGETS).map(([k, v]) => [k, int(t[k as keyof Targets], v, 0, 100_000_000)])) as Targets,
    bottleMenuUrl: link(r.bottleMenuUrl),
    doors: time(r.doors, d.doors),
    close: time(r.close, d.close),
    admissions: d.admissions.map((base) => {
      const a = byKey.get(base.key)
      if (!a) return base
      const free = base.priceCents === 0
      return {
        ...base,
        name: text(a.name, 60) || base.name,
        priceCents: free ? 0 : a.priceCents === null || a.priceCents === undefined ? null : int(a.priceCents, 0, 0, 1_000_000) || null,
        cap: int(a.cap, base.cap, 0, 5000),
        validUntil: a.validUntil === null ? null : time(a.validUntil, base.validUntil ?? '') || null,
        eligibility: text(a.eligibility, 300) || base.eligibility,
      }
    }),
    sectionFeeCents: int(r.sectionFeeCents, d.sectionFeeCents, 100, 10_000_000),
    sectionGuests: int(r.sectionGuests, d.sectionGuests, 1, 50),
    blockedSections: [...new Set([...OWNER_SECTIONS, ...codes(r.blockedSections, d.blockedSections)])],
    celebration: {
      enabled: typeof c.enabled === 'boolean' ? c.enabled : d.celebration.enabled,
      sections: codes(c.sections, d.celebration.sections),
      weeklyLimit: c.weeklyLimit === null || c.weeklyLimit === undefined ? null : int(c.weeklyLimit, 0, 0, 32),
      requireApproval: typeof c.requireApproval === 'boolean' ? c.requireApproval : d.celebration.requireApproval,
      minParty: int(c.minParty, d.celebration.minParty, 1, 50),
      arriveBy: time(c.arriveBy, '') || null,
      cancellation: text(c.cancellation, 500),
      noShow: text(c.noShow, 500),
    },
    title: text(r.title, 80),
    guests: text(r.guests, 300),
    flyerUrl: link(r.flyerUrl),
  }
}
