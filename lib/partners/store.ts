import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { normalizeEmail } from './access'
import { isSettlementStatus, parseTerms, type AgreementTerms, type ExternalKind, type SettlementResult, type SettlementStatus } from './revenue'

/** Raw SQL for the partner tables (see the venue_partner_portal migration). Reads fail soft until it is run. */

const db = () => getPrisma()

export type VenueProfile = { venueId: string; displayName: string; logoUrl: string | null; capacity: number | null; agePolicy: string | null; active: boolean }

export async function loadProfiles(venueIds?: string[]): Promise<VenueProfile[]> {
  try {
    const rows = await db().$queryRaw<{ venue_id: string; display_name: string; logo_url: string | null; capacity: number | null; age_policy: string | null; active: boolean }[]>(
      venueIds
        ? Prisma.sql`SELECT * FROM venue_partner_profiles WHERE venue_id IN (${venueIds.length ? Prisma.join(venueIds) : Prisma.sql`NULL`})`
        : Prisma.sql`SELECT * FROM venue_partner_profiles ORDER BY display_name`)
    return rows.map((r) => ({ venueId: r.venue_id, displayName: r.display_name, logoUrl: r.logo_url, capacity: r.capacity, agePolicy: r.age_policy, active: r.active }))
  } catch {
    return []
  }
}

export async function saveProfile(p: VenueProfile): Promise<void> {
  await db().$executeRaw(Prisma.sql`
    INSERT INTO venue_partner_profiles (venue_id, display_name, logo_url, capacity, age_policy, active)
    VALUES (${p.venueId}, ${p.displayName}, ${p.logoUrl}, ${p.capacity}, ${p.agePolicy}, ${p.active})
    ON CONFLICT (venue_id) DO UPDATE SET display_name = EXCLUDED.display_name, logo_url = EXCLUDED.logo_url,
      capacity = EXCLUDED.capacity, age_policy = EXCLUDED.age_policy, active = EXCLUDED.active`)
}

export type PartnerUser = { id: string; venueId: string; email: string; name: string | null; clerkUserId: string | null; active: boolean; createdAt: Date }

export async function loadPartnerUsers(venueId: string): Promise<PartnerUser[]> {
  try {
    const rows = await db().$queryRaw<{ id: string; venue_id: string; email: string; name: string | null; clerk_user_id: string | null; active: boolean; created_at: Date }[]>(Prisma.sql`
      SELECT id, venue_id, email, name, clerk_user_id, active, created_at FROM venue_partner_users WHERE venue_id = ${venueId} ORDER BY created_at`)
    return rows.map((r) => ({ id: r.id, venueId: r.venue_id, email: r.email, name: r.name, clerkUserId: r.clerk_user_id, active: r.active, createdAt: r.created_at }))
  } catch {
    return []
  }
}

export async function addPartnerUser(input: { venueId: string; email: string; name: string | null; invitedBy: string }): Promise<void> {
  await db().$executeRaw(Prisma.sql`
    INSERT INTO venue_partner_users (id, venue_id, email, name, invited_by)
    VALUES (${crypto.randomUUID()}, ${input.venueId}, ${normalizeEmail(input.email)}, ${input.name}, ${input.invitedBy})
    ON CONFLICT (venue_id, email) DO UPDATE SET active = true, deactivated_at = NULL, name = COALESCE(EXCLUDED.name, venue_partner_users.name)`)
}

export async function setPartnerUserActive(id: string, venueId: string, active: boolean): Promise<void> {
  await db().$executeRaw(Prisma.sql`
    UPDATE venue_partner_users SET active = ${active}, deactivated_at = ${active ? null : new Date()}
    WHERE id = ${id} AND venue_id = ${venueId}`)
}

/** Unbinds the Clerk account so the invite can be claimed again (e.g. the owner changed email). */
export async function resetPartnerUserLogin(id: string, venueId: string): Promise<void> {
  await db().$executeRaw(Prisma.sql`UPDATE venue_partner_users SET clerk_user_id = NULL WHERE id = ${id} AND venue_id = ${venueId}`)
}

export async function loadAccessLog(venueId: string, limit = 200) {
  try {
    return await db().$queryRaw<{ user_id: string; path: string; created_at: Date; email: string | null }[]>(Prisma.sql`
      SELECT l.user_id, l.path, l.created_at, u.email FROM venue_partner_access_log l
      LEFT JOIN venue_partner_users u ON u.id = l.user_id
      WHERE l.venue_id = ${venueId} ORDER BY l.created_at DESC LIMIT ${limit}`)
  } catch {
    return []
  }
}

export type Agreement = { id: string; venueId: string; familyId: string; version: number; name: string; terms: AgreementTerms; createdAt: Date; supersededAt: Date | null }

function toAgreement(r: { id: string; venue_id: string; family_id: string; version: number; name: string; terms: unknown; created_at: Date; superseded_at: Date | null }): Agreement {
  return { id: r.id, venueId: r.venue_id, familyId: r.family_id, version: r.version, name: r.name, terms: parseTerms(r.terms), createdAt: r.created_at, supersededAt: r.superseded_at }
}

export async function loadAgreements(venueId: string, includeHistory = false): Promise<Agreement[]> {
  try {
    const rows = await db().$queryRaw<Parameters<typeof toAgreement>[0][]>(includeHistory
      ? Prisma.sql`SELECT * FROM venue_agreements WHERE venue_id = ${venueId} ORDER BY name, version DESC`
      : Prisma.sql`SELECT * FROM venue_agreements WHERE venue_id = ${venueId} AND superseded_at IS NULL ORDER BY name`)
    return rows.map(toAgreement)
  } catch {
    return []
  }
}

export async function loadAgreementById(id: string): Promise<Agreement | null> {
  try {
    const rows = await db().$queryRaw<Parameters<typeof toAgreement>[0][]>(Prisma.sql`SELECT * FROM venue_agreements WHERE id = ${id}`)
    return rows[0] ? toAgreement(rows[0]) : null
  } catch {
    return null
  }
}

/** New agreement, or a new version of an existing one. The old version is retired, never changed. */
export async function saveAgreement(input: { venueId: string; familyId?: string | null; name: string; terms: AgreementTerms; actor: string }): Promise<string> {
  const familyId = input.familyId || crypto.randomUUID()
  const id = crypto.randomUUID()
  await db().$transaction([
    db().$executeRaw(Prisma.sql`UPDATE venue_agreements SET superseded_at = now() WHERE family_id = ${familyId} AND venue_id = ${input.venueId} AND superseded_at IS NULL`),
    db().$executeRaw(Prisma.sql`
      INSERT INTO venue_agreements (id, venue_id, family_id, version, name, terms, created_by)
      VALUES (${id}, ${input.venueId}, ${familyId},
        (SELECT COALESCE(MAX(version), 0) + 1 FROM venue_agreements WHERE family_id = ${familyId}),
        ${input.name}, ${JSON.stringify(input.terms)}::jsonb, ${input.actor})`),
  ])
  return id
}

export type EventTerms = { eventId: string; agreementFamily: string | null; series: string | null }

export async function loadEventTerms(eventIds: string[]): Promise<Map<string, EventTerms>> {
  const out = new Map<string, EventTerms>()
  if (eventIds.length === 0) return out
  try {
    const rows = await db().$queryRaw<{ event_id: string; agreement_family: string | null; series: string | null }[]>(Prisma.sql`
      SELECT event_id, agreement_family, series FROM venue_event_terms WHERE event_id IN (${Prisma.join(eventIds)})`)
    for (const r of rows) out.set(r.event_id, { eventId: r.event_id, agreementFamily: r.agreement_family, series: r.series })
  } catch {
    /* table not created yet */
  }
  return out
}

export async function saveEventTerms(input: { eventId: string; agreementFamily: string | null; series: string | null; actor: string }): Promise<void> {
  await db().$executeRaw(Prisma.sql`
    INSERT INTO venue_event_terms (event_id, agreement_family, series, updated_by, updated_at)
    VALUES (${input.eventId}, ${input.agreementFamily}, ${input.series}, ${input.actor}, now())
    ON CONFLICT (event_id) DO UPDATE SET agreement_family = EXCLUDED.agreement_family, series = EXCLUDED.series,
      updated_by = EXCLUDED.updated_by, updated_at = now()`)
}

export type ExternalEntry = { id: string; eventId: string; kind: ExternalKind; amountCents: number; collectedBy: 'venue' | 'organizer'; label: string | null; status: 'reported' | 'reconciled'; createdAt: Date }

export async function loadExternal(eventIds: string[]): Promise<ExternalEntry[]> {
  if (eventIds.length === 0) return []
  try {
    const rows = await db().$queryRaw<{ id: string; event_id: string; kind: string; amount_cents: number; collected_by: string; label: string | null; status: string; created_at: Date }[]>(Prisma.sql`
      SELECT id, event_id, kind, amount_cents, collected_by, label, status, created_at FROM venue_external_revenue
      WHERE event_id IN (${Prisma.join(eventIds)}) AND voided_at IS NULL ORDER BY created_at`)
    return rows.map((r) => ({
      id: r.id, eventId: r.event_id, kind: r.kind as ExternalKind, amountCents: r.amount_cents,
      collectedBy: r.collected_by === 'organizer' ? 'organizer' : 'venue', label: r.label,
      status: r.status === 'reconciled' ? 'reconciled' : 'reported', createdAt: r.created_at,
    }))
  } catch {
    return []
  }
}

export async function addExternal(input: { eventId: string; kind: ExternalKind; amountCents: number; collectedBy: 'venue' | 'organizer'; label: string | null; actor: string }): Promise<void> {
  await db().$executeRaw(Prisma.sql`
    INSERT INTO venue_external_revenue (id, event_id, kind, amount_cents, collected_by, label, entered_by)
    VALUES (${crypto.randomUUID()}, ${input.eventId}, ${input.kind}, ${input.amountCents}, ${input.collectedBy}, ${input.label}, ${input.actor})`)
}

export async function updateExternal(id: string, eventId: string, change: { status?: 'reported' | 'reconciled'; void?: boolean }): Promise<void> {
  if (change.void) {
    await db().$executeRaw(Prisma.sql`UPDATE venue_external_revenue SET voided_at = now() WHERE id = ${id} AND event_id = ${eventId}`)
  } else if (change.status) {
    await db().$executeRaw(Prisma.sql`UPDATE venue_external_revenue SET status = ${change.status} WHERE id = ${id} AND event_id = ${eventId}`)
  }
}

export type Settlement = {
  id: string; eventId: string; venueId: string; agreementId: string | null
  snapshot: { agreementName?: string; agreementVersion?: number; result: SettlementResult } & Record<string, unknown>
  totalCents: number; payingParty: string; receivingParty: string; status: SettlementStatus; paidCents: number
  settlementDate: Date | null; paymentReference: string | null; createdAt: Date; updatedAt: Date
}

type SettlementRow = { id: string; event_id: string; venue_id: string; agreement_id: string | null; snapshot: unknown; total_cents: number; paying_party: string; receiving_party: string; status: string; paid_cents: number; settlement_date: Date | null; payment_reference: string | null; created_at: Date; updated_at: Date }

function toSettlement(r: SettlementRow): Settlement {
  return {
    id: r.id, eventId: r.event_id, venueId: r.venue_id, agreementId: r.agreement_id,
    snapshot: (r.snapshot ?? {}) as Settlement['snapshot'], totalCents: r.total_cents, payingParty: r.paying_party,
    receivingParty: r.receiving_party, status: isSettlementStatus(r.status) ? r.status : 'pending', paidCents: r.paid_cents,
    settlementDate: r.settlement_date, paymentReference: r.payment_reference, createdAt: r.created_at, updatedAt: r.updated_at,
  }
}

/** Always filtered by venue: a settlement id from the browser cannot reach another venue's row. */
export async function loadSettlements(venueIds: string[], eventId?: string): Promise<Settlement[]> {
  if (venueIds.length === 0) return []
  try {
    const rows = await db().$queryRaw<SettlementRow[]>(Prisma.sql`
      SELECT * FROM venue_settlements WHERE venue_id IN (${Prisma.join(venueIds)})
      ${eventId ? Prisma.sql`AND event_id = ${eventId}` : Prisma.empty}
      ORDER BY created_at DESC`)
    return rows.map(toSettlement)
  } catch {
    return []
  }
}

export async function createSettlement(input: { eventId: string; venueId: string; agreementId: string | null; snapshot: Record<string, unknown>; result: SettlementResult; actor: string }): Promise<string> {
  const id = crypto.randomUUID()
  const party = (p: string) => (p === 'venue' ? 'Venue' : p === 'organizer' ? 'Fifty Hospitality' : '—')
  await db().$executeRaw(Prisma.sql`
    INSERT INTO venue_settlements (id, event_id, venue_id, agreement_id, snapshot, total_cents, paying_party, receiving_party, created_by)
    VALUES (${id}, ${input.eventId}, ${input.venueId}, ${input.agreementId}, ${JSON.stringify(input.snapshot)}::jsonb,
      ${input.result.totalCents}, ${party(input.result.payingParty)}, ${party(input.result.receivingParty)}, ${input.actor})`)
  await audit(id, input.actor, 'created', { totalCents: input.result.totalCents })
  return id
}

export async function updateSettlement(id: string, venueId: string, actor: string, change: { status: SettlementStatus; paidCents: number; settlementDate: Date | null; paymentReference: string | null }): Promise<void> {
  const before = (await loadSettlements([venueId])).find((s) => s.id === id)
  if (!before) throw new Error('Settlement not found')
  await db().$executeRaw(Prisma.sql`
    UPDATE venue_settlements SET status = ${change.status}, paid_cents = ${change.paidCents}, settlement_date = ${change.settlementDate},
      payment_reference = ${change.paymentReference}, updated_at = now()
    WHERE id = ${id} AND venue_id = ${venueId}`)
  await audit(id, actor, 'updated', {
    before: { status: before.status, paidCents: before.paidCents, settlementDate: before.settlementDate, paymentReference: before.paymentReference },
    after: change,
  })
}

async function audit(settlementId: string, actor: string, action: string, detail: unknown) {
  await db().$executeRaw(Prisma.sql`
    INSERT INTO venue_settlement_audit (id, settlement_id, actor, action, detail)
    VALUES (${crypto.randomUUID()}, ${settlementId}, ${actor}, ${action}, ${JSON.stringify(detail)}::jsonb)`)
}

export async function loadSettlementAudit(settlementIds: string[]) {
  if (settlementIds.length === 0) return []
  try {
    return await db().$queryRaw<{ settlement_id: string; actor: string; action: string; detail: unknown; created_at: Date }[]>(Prisma.sql`
      SELECT settlement_id, actor, action, detail, created_at FROM venue_settlement_audit
      WHERE settlement_id IN (${Prisma.join(settlementIds)}) ORDER BY created_at DESC`)
  } catch {
    return []
  }
}
