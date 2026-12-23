/** Nightlife rules. Pure functions so the server, admin and tests agree. Money in cents. */

export const REQUEST_KINDS = ['guestlist', 'section', 'birthday', 'join', 'contact'] as const
export type RequestKind = (typeof REQUEST_KINDS)[number]
export const REQUEST_KIND_LABEL: Record<RequestKind, string> = {
  guestlist: 'Guestlist', section: 'Section reservation', birthday: 'Birthday / occasion', join: 'Join the team', contact: 'Contact',
}
export const REQUEST_STATUSES = ['pending', 'confirmed', 'declined', 'arrived', 'no_show', 'cancelled'] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

export type GuestlistSettings = { guestlistOpen: boolean; guestlistCutoffAt: Date | null; guestlistCap: number | null }

/** Whether the guestlist takes sign-ups right now. The whole cutoff minute counts (10:30 PM closes at 10:31). */
export function guestlistState(s: GuestlistSettings | null, eventStartsAt: Date, now: Date, headcount: number, partySize = 1): { open: boolean; reason: string | null } {
  const settings = s ?? { guestlistOpen: true, guestlistCutoffAt: null, guestlistCap: null }
  if (!settings.guestlistOpen) return { open: false, reason: 'The guestlist is closed for this event.' }
  const cutoff = settings.guestlistCutoffAt ?? eventStartsAt
  const closesAt = Math.floor(cutoff.getTime() / 60_000) * 60_000 + 60_000
  if (now.getTime() >= closesAt) return { open: false, reason: 'The guestlist has closed for this event.' }
  if (settings.guestlistCap != null && headcount + partySize > settings.guestlistCap) return { open: false, reason: 'The guestlist is full.' }
  return { open: true, reason: null }
}

export type Section = {
  id: string; eventId: string; name: string; capacity: number; quantity: number; reservationFeeCents: number
  bottleMinimumCents: number; includedAdmissions: number; conditions: string | null; mapUrl: string | null
  birthdayFeeWaived: boolean; active: boolean; sortOrder: number
}

/** Sections left: quantity minus confirmed (or arrived) reservations of that section. */
export function sectionsLeft(section: Pick<Section, 'quantity' | 'active'>, booked: number): number {
  return section.active ? Math.max(0, section.quantity - booked) : 0
}

/** What the guest owes. The reservation fee can be waived for birthdays/anniversaries; the bottle minimum never is. */
export function reservationQuote(section: Pick<Section, 'reservationFeeCents' | 'bottleMinimumCents' | 'birthdayFeeWaived'>, occasion: string | null | undefined) {
  const celebrating = !!occasion && /birthday|anniversary/i.test(occasion)
  const waived = celebrating && section.birthdayFeeWaived
  return {
    reservationFeeCents: waived ? 0 : section.reservationFeeCents,
    feeWaived: waived && section.reservationFeeCents > 0,
    bottleMinimumCents: section.bottleMinimumCents,
  }
}

export type Promoter = { id: string; code: string; name: string; email: string | null; phone: string | null; sectionCommissionBps: number; guestBountyCents: number; active: boolean }

/**
 * Promoter earnings: a share of the reservation fees for sections they brought that were confirmed or arrived,
 * plus a flat amount per guestlist guest who actually arrived. General ticket revenue is never included.
 */
export function promoterEarnings(p: Pick<Promoter, 'sectionCommissionBps' | 'guestBountyCents'>, rows: { kind: string; status: string; partySize: number; feeCents: number }[]) {
  const sections = rows.filter((r) => r.kind !== 'guestlist' && (r.status === 'confirmed' || r.status === 'arrived') && r.feeCents > 0)
  const arrivedGuests = rows.filter((r) => r.kind === 'guestlist' && r.status === 'arrived').reduce((s, r) => s + r.partySize, 0)
  const sectionFees = sections.reduce((s, r) => s + r.feeCents, 0)
  return {
    sectionsBooked: sections.length,
    sectionFeesCents: sectionFees,
    sectionCommissionCents: Math.round((sectionFees * p.sectionCommissionBps) / 10_000),
    guestsSignedUp: rows.filter((r) => r.kind === 'guestlist' && r.status !== 'declined' && r.status !== 'cancelled').reduce((s, r) => s + r.partySize, 0),
    guestsArrived: arrivedGuests,
    guestBountyTotalCents: arrivedGuests * p.guestBountyCents,
    totalCents: Math.round((sectionFees * p.sectionCommissionBps) / 10_000) + arrivedGuests * p.guestBountyCents,
  }
}

export function cleanPromoterCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const code = value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40)
  return code || null
}

export function usd(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`
}
