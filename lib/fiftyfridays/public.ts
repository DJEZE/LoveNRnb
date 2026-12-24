import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { feeUnitsPerPurchase } from '@/lib/tickets/bundle'
import { FF, LADIES_KEY } from './config'
import { reconcileSession } from './confirm'
import { admissionStates, loadExperience, loadSessions, sectionStates, type Experience, type Session } from './store'
import { bookingFridays, clockLabel, fridayLabel } from './time'

export type PublicFriday = { date: string; short: string; label: string; title: string; open: boolean }
export type PublicTicket = { key: string; name: string; note: string; eligibility: string; totalCents: number; feeCents: number; left: number; onSale: boolean }
export type PublicSection = { code: string; bottles: number; guests: number; available: boolean; celebration: boolean }
export type PublicNight = PublicFriday & {
  doors: string; close: string; ladiesUntil: string | null; guests: string; flyerUrl: string | null; bottleMenuUrl: string | null
  rsvp: PublicTicket | null; tickets: PublicTicket[]; sections: PublicSection[]; sectionTotalCents: number; sectionFeeCents: number; sectionGuests: number
  celebration: { enabled: boolean; approval: boolean; minParty: number; arriveBy: string | null; cancellation: string; noShow: string }
}

/** Fridays people can see: in the booking window and not canceled. Empty until the owner goes live. */
export async function publicFridays(now = new Date()): Promise<{ experience: Experience | null; fridays: (PublicFriday & { session: Session })[] }> {
  const experience = await loadExperience()
  if (experience?.status !== 'live') return { experience, fridays: [] }
  const [first] = bookingFridays({ now, startDate: experience.startDate, weeks: 1 })
  const sessions = (await loadSessions()).filter((s) => s.date >= first && s.status !== 'canceled')
  return { experience, fridays: sessions.map((s) => ({ date: s.date, short: fridayLabel(s.date, 'short'), label: fridayLabel(s.date), title: s.settings.title, open: s.status === 'open', session: s })) }
}

/** What the page may show for one Friday. No names, counts of bookings, or reasons a section is taken. */
export async function publicNight(f: PublicFriday & { session: Session }, now = new Date()): Promise<PublicNight> {
  const { session, ...friday } = f
  const cfg = session.settings
  await reconcileSession(session.id, now)
  const [admissions, sections] = await Promise.all([admissionStates(session.id, now), sectionStates(session.id, now)])
  const open = session.status === 'open'
  const tickets = admissions.flatMap((a): PublicTicket[] => {
    const t = cfg.admissions.find((x) => x.key === a.key)
    if (!t || t.audience !== 'public' || t.priceCents === null) return []
    const q = buyerFeeQuote(a.priceCents, 1)
    return [{ key: a.key, name: a.name, note: t.validUntil ? `Valid until ${clockLabel(t.validUntil)}` : '', eligibility: t.eligibility, totalCents: q.totalCents, feeCents: q.feeCents, left: Math.min(a.left, 8), onSale: open && a.active && a.left > 0 }]
  })
  const ladies = cfg.admissions.find((a) => a.key === LADIES_KEY)
  return {
    ...friday, doors: clockLabel(cfg.doors), close: clockLabel(cfg.close), ladiesUntil: ladies?.validUntil ? clockLabel(ladies.validUntil) : null,
    guests: cfg.guests, flyerUrl: cfg.flyerUrl, bottleMenuUrl: cfg.bottleMenuUrl,
    rsvp: tickets.find((t) => t.key === LADIES_KEY) ?? null, tickets: tickets.filter((t) => t.key !== LADIES_KEY),
    sections: sections.map((s) => ({ code: s.code, bottles: s.bottles, guests: s.guests, available: open && s.status === 'available', celebration: cfg.celebration.enabled && cfg.celebration.sections.includes(s.code) })),
    sectionFeeCents: cfg.sectionFeeCents, sectionTotalCents: buyerFeeQuote(cfg.sectionFeeCents, feeUnitsPerPurchase({ isTable: true })).totalCents, sectionGuests: cfg.sectionGuests,
    celebration: { enabled: cfg.celebration.enabled, approval: cfg.celebration.requireApproval, minParty: cfg.celebration.minParty, arriveBy: cfg.celebration.arriveBy ? clockLabel(cfg.celebration.arriveBy) : null, cancellation: cfg.celebration.cancellation, noShow: cfg.celebration.noShow },
  }
}
export const FF_PATH = `/${FF.slug}`
