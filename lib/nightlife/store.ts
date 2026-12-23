import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import type { GuestlistSettings, Promoter, RequestKind, RequestStatus, Section } from './rules'

/** Raw SQL for the nightlife tables (20261226000000_nightlife). Reads fail soft until the SQL is run. */

const db = () => getPrisma()

export async function nightlifeReady(): Promise<boolean> {
  try {
    await db().$queryRaw(Prisma.sql`SELECT 1 FROM nightlife_requests LIMIT 1`)
    return true
  } catch {
    return false
  }
}

export async function loadSettings(eventId: string): Promise<(GuestlistSettings & { guestlistNote: string | null }) | null> {
  try {
    const rows = await db().$queryRaw<{ guestlist_open: boolean; guestlist_cutoff_at: Date | null; guestlist_cap: number | null; guestlist_note: string | null }[]>(Prisma.sql`
      SELECT guestlist_open, guestlist_cutoff_at, guestlist_cap, guestlist_note FROM nightlife_event_settings WHERE event_id = ${eventId}`)
    const r = rows[0]
    return r ? { guestlistOpen: r.guestlist_open, guestlistCutoffAt: r.guestlist_cutoff_at, guestlistCap: r.guestlist_cap, guestlistNote: r.guestlist_note } : null
  } catch {
    return null
  }
}

export async function saveSettings(eventId: string, s: GuestlistSettings & { guestlistNote: string | null }): Promise<void> {
  await db().$executeRaw(Prisma.sql`
    INSERT INTO nightlife_event_settings (event_id, guestlist_open, guestlist_cutoff_at, guestlist_cap, guestlist_note, updated_at)
    VALUES (${eventId}, ${s.guestlistOpen}, ${s.guestlistCutoffAt}, ${s.guestlistCap}, ${s.guestlistNote}, now())
    ON CONFLICT (event_id) DO UPDATE SET guestlist_open = EXCLUDED.guestlist_open, guestlist_cutoff_at = EXCLUDED.guestlist_cutoff_at,
      guestlist_cap = EXCLUDED.guestlist_cap, guestlist_note = EXCLUDED.guestlist_note, updated_at = now()`)
}

type SectionRow = { id: string; event_id: string; name: string; capacity: number; quantity: number; reservation_fee_cents: number; bottle_minimum_cents: number; included_admissions: number; conditions: string | null; map_url: string | null; birthday_fee_waived: boolean; active: boolean; sort_order: number }
const toSection = (r: SectionRow): Section => ({
  id: r.id, eventId: r.event_id, name: r.name, capacity: r.capacity, quantity: r.quantity, reservationFeeCents: r.reservation_fee_cents,
  bottleMinimumCents: r.bottle_minimum_cents, includedAdmissions: r.included_admissions, conditions: r.conditions, mapUrl: r.map_url,
  birthdayFeeWaived: r.birthday_fee_waived, active: r.active, sortOrder: r.sort_order,
})

export async function loadSections(eventIds: string[]): Promise<Section[]> {
  if (eventIds.length === 0) return []
  try {
    const rows = await db().$queryRaw<SectionRow[]>(Prisma.sql`SELECT * FROM nightlife_sections WHERE event_id IN (${Prisma.join(eventIds)}) ORDER BY sort_order, reservation_fee_cents DESC, name`)
    return rows.map(toSection)
  } catch {
    return []
  }
}

export async function saveSection(s: Omit<Section, 'id'> & { id?: string | null }): Promise<string> {
  const id = s.id || crypto.randomUUID()
  await db().$executeRaw(Prisma.sql`
    INSERT INTO nightlife_sections (id, event_id, name, capacity, quantity, reservation_fee_cents, bottle_minimum_cents, included_admissions, conditions, map_url, birthday_fee_waived, active, sort_order)
    VALUES (${id}, ${s.eventId}, ${s.name}, ${s.capacity}, ${s.quantity}, ${s.reservationFeeCents}, ${s.bottleMinimumCents}, ${s.includedAdmissions}, ${s.conditions}, ${s.mapUrl}, ${s.birthdayFeeWaived}, ${s.active}, ${s.sortOrder})
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, capacity = EXCLUDED.capacity, quantity = EXCLUDED.quantity,
      reservation_fee_cents = EXCLUDED.reservation_fee_cents, bottle_minimum_cents = EXCLUDED.bottle_minimum_cents,
      included_admissions = EXCLUDED.included_admissions, conditions = EXCLUDED.conditions, map_url = EXCLUDED.map_url,
      birthday_fee_waived = EXCLUDED.birthday_fee_waived, active = EXCLUDED.active, sort_order = EXCLUDED.sort_order
    WHERE nightlife_sections.event_id = EXCLUDED.event_id`)
  return id
}

/** Confirmed (or arrived) reservations per section — what counts against a section's quantity. */
export async function bookedBySection(eventIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  if (eventIds.length === 0) return out
  try {
    const rows = await db().$queryRaw<{ section_id: string; n: bigint }[]>(Prisma.sql`
      SELECT section_id, COUNT(*)::bigint AS n FROM nightlife_requests
      WHERE event_id IN (${Prisma.join(eventIds)}) AND section_id IS NOT NULL AND status IN ('confirmed', 'arrived')
      GROUP BY section_id`)
    for (const r of rows) out.set(r.section_id, Number(r.n))
  } catch {
    /* not set up */
  }
  return out
}

export async function guestlistHeadcount(eventId: string): Promise<number> {
  try {
    const rows = await db().$queryRaw<{ n: bigint | null }[]>(Prisma.sql`
      SELECT COALESCE(SUM(party_size), 0)::bigint AS n FROM nightlife_requests
      WHERE event_id = ${eventId} AND kind = 'guestlist' AND status NOT IN ('declined', 'cancelled')`)
    return Number(rows[0]?.n ?? 0)
  } catch {
    return 0
  }
}

type PromoterRow = { id: string; code: string; name: string; email: string | null; phone: string | null; section_commission_bps: number; guest_bounty_cents: number; active: boolean }
const toPromoter = (r: PromoterRow): Promoter => ({ id: r.id, code: r.code, name: r.name, email: r.email, phone: r.phone, sectionCommissionBps: r.section_commission_bps, guestBountyCents: r.guest_bounty_cents, active: r.active })

export async function loadPromoters(): Promise<Promoter[]> {
  try {
    return (await db().$queryRaw<PromoterRow[]>(Prisma.sql`SELECT * FROM promoters ORDER BY name`)).map(toPromoter)
  } catch {
    return []
  }
}

export async function promoterByCode(code: string): Promise<Promoter | null> {
  try {
    const rows = await db().$queryRaw<PromoterRow[]>(Prisma.sql`SELECT * FROM promoters WHERE code = ${code} AND active LIMIT 1`)
    return rows[0] ? toPromoter(rows[0]) : null
  } catch {
    return null
  }
}

export async function savePromoter(p: Omit<Promoter, 'id'> & { id?: string | null }): Promise<string> {
  const id = p.id || crypto.randomUUID()
  await db().$executeRaw(Prisma.sql`
    INSERT INTO promoters (id, code, name, email, phone, section_commission_bps, guest_bounty_cents, active)
    VALUES (${id}, ${p.code}, ${p.name}, ${p.email}, ${p.phone}, ${p.sectionCommissionBps}, ${p.guestBountyCents}, ${p.active})
    ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, name = EXCLUDED.name, email = EXCLUDED.email, phone = EXCLUDED.phone,
      section_commission_bps = EXCLUDED.section_commission_bps, guest_bounty_cents = EXCLUDED.guest_bounty_cents, active = EXCLUDED.active`)
  return id
}

export type NightlifeRequest = {
  id: string; kind: RequestKind; site: string; eventId: string | null; sectionId: string | null; promoterId: string | null
  name: string; email: string; phone: string | null; partySize: number; occasion: string | null; message: string | null
  status: RequestStatus; adminNote: string | null; createdAt: Date
}
type RequestRow = { id: string; kind: string; site: string; event_id: string | null; section_id: string | null; promoter_id: string | null; name: string; email: string; phone: string | null; party_size: number; occasion: string | null; message: string | null; status: string; admin_note: string | null; created_at: Date }
const toRequest = (r: RequestRow): NightlifeRequest => ({
  id: r.id, kind: r.kind as RequestKind, site: r.site, eventId: r.event_id, sectionId: r.section_id, promoterId: r.promoter_id,
  name: r.name, email: r.email, phone: r.phone, partySize: r.party_size, occasion: r.occasion, message: r.message,
  status: r.status as RequestStatus, adminNote: r.admin_note, createdAt: r.created_at,
})

export async function insertRequest(r: Omit<NightlifeRequest, 'id' | 'status' | 'adminNote' | 'createdAt'>): Promise<string> {
  const id = crypto.randomUUID()
  await db().$executeRaw(Prisma.sql`
    INSERT INTO nightlife_requests (id, kind, site, event_id, section_id, promoter_id, name, email, phone, party_size, occasion, message)
    VALUES (${id}, ${r.kind}, ${r.site}, ${r.eventId}, ${r.sectionId}, ${r.promoterId}, ${r.name}, ${r.email}, ${r.phone}, ${r.partySize}, ${r.occasion}, ${r.message})`)
  return id
}

export async function loadRequests(filter: { eventId?: string; kind?: string; promoterId?: string; limit?: number }): Promise<NightlifeRequest[]> {
  try {
    const where = [Prisma.sql`TRUE`]
    if (filter.eventId) where.push(Prisma.sql`event_id = ${filter.eventId}`)
    if (filter.kind) where.push(Prisma.sql`kind = ${filter.kind}`)
    if (filter.promoterId) where.push(Prisma.sql`promoter_id = ${filter.promoterId}`)
    const rows = await db().$queryRaw<RequestRow[]>(Prisma.sql`
      SELECT * FROM nightlife_requests WHERE ${Prisma.join(where, ' AND ')} ORDER BY created_at DESC LIMIT ${filter.limit ?? 500}`)
    return rows.map(toRequest)
  } catch {
    return []
  }
}

export async function updateRequest(id: string, status: RequestStatus, adminNote: string | null): Promise<void> {
  await db().$executeRaw(Prisma.sql`UPDATE nightlife_requests SET status = ${status}, admin_note = ${adminNote}, updated_at = now() WHERE id = ${id}`)
}
