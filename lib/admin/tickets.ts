import { isTableTier, ticketsInBundle } from '@/lib/tickets/bundle'
import { formatCents } from '@/lib/tickets/money'

export const TICKET_KINDS = [
  'ga',
  'ga_plus',
  'vip',
  'early_bird',
  'door',
  'comp',
  'staff',
  'group_bundle',
  'add_on',
] as const

export type TicketKindName = (typeof TICKET_KINDS)[number]

/** General admission. The schema's ordinary paid tier. */
export const DEFAULT_TICKET_KIND: TicketKindName = 'ga'

export const TICKET_KIND_LABELS: Record<TicketKindName, string> = {
  ga: 'General admission',
  ga_plus: 'GA+',
  vip: 'VIP',
  early_bird: 'Early bird',
  door: 'Door',
  comp: 'Comp',
  staff: 'Staff',
  group_bundle: 'Group bundle',
  add_on: 'Add-on',
}

const INVENTORY_CAP_MAX = 2_147_483_647

/** A tier capacity is a positive whole number. Blank and fractional values are rejected. */
export function parseInventoryCap(value: unknown): number | null {
  if (typeof value === 'boolean' || value == null) return null
  if (typeof value !== 'number' && typeof value !== 'string') return null
  if (typeof value === 'string' && value.trim() === '') return null
  const cap = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(cap) || cap < 1 || cap > INVENTORY_CAP_MAX) return null
  return cap
}

export function isTicketKind(value: unknown): value is TicketKindName {
  return typeof value === 'string' && (TICKET_KINDS as readonly string[]).includes(value)
}

/** Blank and whitespace-only text is treated as omitted. */
export function optionalText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export const SHORT_DESCRIPTION_MAX = 140
export const LONG_DESCRIPTION_MAX = 5000

export const SHORT_DESCRIPTION_TOO_LONG =
  'Short description must be 140 characters or fewer. Shorten it before saving.'

export const LONG_DESCRIPTION_TOO_LONG =
  'Full description must be 5000 characters or fewer. Shorten it before saving.'

/** Length is measured after trimming. Internal line breaks count. */
export function shortDescriptionError(value: string): string | null {
  return value.trim().length > SHORT_DESCRIPTION_MAX ? SHORT_DESCRIPTION_TOO_LONG : null
}

/** Length is measured after trimming. Internal line breaks count. */
export function longDescriptionError(value: string): string | null {
  return value.trim().length > LONG_DESCRIPTION_MAX ? LONG_DESCRIPTION_TOO_LONG : null
}

/**
 * Bundles (LADIES BOGO and other 2-packs) are priced per person in the admin. The database, the API and
 * checkout always hold the price of the whole pack. Singles and tables are typed as the full price: 1 here.
 */
export function peoplePerPrice(tier: { bundleSize?: number | null; admits?: number | null; isTable?: boolean | null }): number {
  return isTableTier(tier) ? 1 : ticketsInBundle(tier)
}

/** What the price box shows for a stored price. */
export function priceBoxValue(storedCents: number, people: number): string {
  return String(Math.round(storedCents / people) / 100)
}

/**
 * The price to store for what was typed. When the box still shows the stored price, the stored price is
 * kept as is, so saving without a change never moves it (a $10 pack of 3 shows 3.33).
 */
export function priceBoxCents(typed: string, people: number, storedCents?: number): number {
  if (storedCents !== undefined && typed === priceBoxValue(storedCents, people)) return storedCents
  return Math.round(Number(typed) * 100) * people
}

/** The line under the price box. Null for singles, tables, free tickets and an empty box. */
export function packPriceLine(cents: number, people: number): string | null {
  return people > 1 && cents > 0 ? `Customers pay ${formatCents(cents)} for the ${people}-pack` : null
}
