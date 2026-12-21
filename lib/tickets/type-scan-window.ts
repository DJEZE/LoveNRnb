import crypto from 'node:crypto'
import { Prisma, type PrismaClient } from '@prisma/client'

type Db = PrismaClient | Prisma.TransactionClient

/**
 * Per-ticket-type scan window ("Complimentary Admission: valid until 10:30 PM"). It is separate from the
 * ticket's sale times and from the whole event's scan window. Columns are read with raw SQL so the site
 * keeps working before the migration is run: until then every ticket type is unrestricted, as today.
 */
export type TypeScanRule = {
  restricted: boolean
  opensAt: Date | null
  cutoffAt: Date | null
  overrideAllowed: boolean
  message: string | null
}

const MINUTE = 60_000

function floorToMinute(date: Date): number {
  return Math.floor(date.getTime() / MINUTE) * MINUTE
}

export type TypeScanCheck =
  | { ok: true }
  | { ok: false; reason: 'entry_expired' | 'entry_not_open'; message: string; window: string }

export function formatClock(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(date)
}

/** "9:00 PM – 10:30 PM", "until 10:30 PM", "from 9:00 PM". */
export function windowLabel(rule: TypeScanRule, timeZone: string): string {
  const from = rule.opensAt ? formatClock(rule.opensAt, timeZone) : null
  const to = rule.cutoffAt ? formatClock(rule.cutoffAt, timeZone) : null
  if (from && to) return `${from} – ${to}`
  if (to) return `until ${to}`
  if (from) return `from ${from}`
  return ''
}

/**
 * Pure decision, using the server's clock. The whole cutoff minute is still valid: with a 10:30 PM cutoff,
 * 10:30:59 PM is accepted and 10:31:00 PM is rejected. The start is valid from the first second of its minute.
 * Times are absolute (UTC), so the venue time zone, daylight saving and nights that run past midnight need
 * no special handling.
 */
export function checkTypeScanWindow(rule: TypeScanRule | null, now: Date, timeZone: string): TypeScanCheck {
  if (!rule || !rule.restricted) return { ok: true }
  const window = windowLabel(rule, timeZone)
  if (rule.opensAt && now.getTime() < floorToMinute(rule.opensAt)) {
    return {
      ok: false,
      reason: 'entry_not_open',
      window,
      message: `ENTRY WINDOW NOT YET OPEN — This ticket is valid from ${formatClock(rule.opensAt, timeZone)}.`,
    }
  }
  if (rule.cutoffAt && now.getTime() >= floorToMinute(rule.cutoffAt) + MINUTE) {
    return {
      ok: false,
      reason: 'entry_expired',
      window,
      message: rule.message?.trim()
        || `ENTRY WINDOW EXPIRED — This ticket was only valid until ${formatClock(rule.cutoffAt, timeZone)}.`,
    }
  }
  return { ok: true }
}

/** Short customer line: "Valid until 10:30 PM", "Valid 9:00 PM – 10:30 PM". Empty when unrestricted. */
export function customerValidLabel(rule: TypeScanRule | null, timeZone: string): string {
  if (!rule || !rule.restricted) return ''
  const label = windowLabel(rule, timeZone)
  if (!label) return ''
  return label.startsWith('until') || label.startsWith('from') ? `Valid ${label}` : `Valid ${label}`
}

/** Longer customer note for the ticket page, checkout and email. */
export function customerValidNote(rule: TypeScanRule | null, timeZone: string): string {
  if (!rule || !rule.restricted || !rule.cutoffAt) return customerValidLabel(rule, timeZone)
  const time = formatClock(rule.cutoffAt, timeZone)
  return `${customerValidLabel(rule, timeZone)}. You must arrive and have your ticket scanned by ${time}. Admission is not guaranteed after ${time}. A new ticket may be required for entry.`
}

type RuleRow = {
  id: string
  scan_restricted: boolean | null
  scan_opens_at: Date | null
  scan_cutoff_at: Date | null
  scan_override_allowed: boolean | null
  scan_expired_message: string | null
}

export async function loadTypeScanRules(db: Db, ticketTypeIds: string[]): Promise<Map<string, TypeScanRule>> {
  const out = new Map<string, TypeScanRule>()
  if (ticketTypeIds.length === 0) return out
  try {
    const rows = await db.$queryRaw<RuleRow[]>(Prisma.sql`
      SELECT id, scan_restricted, scan_opens_at, scan_cutoff_at, scan_override_allowed, scan_expired_message
      FROM ticket_types WHERE id IN (${Prisma.join(ticketTypeIds)}) AND scan_restricted = true`)
    for (const row of rows) {
      out.set(row.id, {
        restricted: row.scan_restricted === true,
        opensAt: row.scan_opens_at,
        cutoffAt: row.scan_cutoff_at,
        overrideAllowed: row.scan_override_allowed === true,
        message: row.scan_expired_message,
      })
    }
  } catch {
    // Migration not run yet: no ticket type is restricted.
  }
  return out
}

export async function saveTypeScanRule(db: Db, ticketTypeId: string, rule: TypeScanRule): Promise<void> {
  await db.$executeRaw(Prisma.sql`
    UPDATE ticket_types SET
      scan_restricted = ${rule.restricted},
      scan_opens_at = ${rule.opensAt},
      scan_cutoff_at = ${rule.cutoffAt},
      scan_override_allowed = ${rule.overrideAllowed},
      scan_expired_message = ${rule.message}
    WHERE id = ${ticketTypeId}`)
}

/** Admin input: { enabled, opensAt, cutoffAt, overrideAllowed, message } with ISO times (already UTC). */
export function parseTypeScanRule(input: unknown): { ok: true; rule: TypeScanRule } | { ok: false; error: string } {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const restricted = o.enabled === true
  const date = (v: unknown) => {
    if (v === null || v === undefined || v === '') return null
    const d = new Date(String(v))
    return Number.isNaN(d.getTime()) ? undefined : d
  }
  const opensAt = date(o.opensAt)
  const cutoffAt = date(o.cutoffAt)
  if (opensAt === undefined || cutoffAt === undefined) return { ok: false, error: 'Enter valid scan times.' }
  if (restricted && !cutoffAt) return { ok: false, error: 'Set a scan cutoff time, or turn off time restricted entry.' }
  if (opensAt && cutoffAt && opensAt.getTime() >= cutoffAt.getTime()) {
    return { ok: false, error: 'The scan start has to be before the cutoff.' }
  }
  const message = typeof o.message === 'string' && o.message.trim() ? o.message.trim().slice(0, 300) : null
  return { ok: true, rule: { restricted, opensAt, cutoffAt, overrideAllowed: o.overrideAllowed === true, message } }
}

/** Never blocks a scan: logs and moves on if the table is missing. */
export async function logScanAttempt(db: Db, input: { ticketId: string; ticketTypeId: string; eventId: string; outcome: 'expired' | 'not_open'; scannedBy: string | null }) {
  try {
    await db.$executeRaw(Prisma.sql`
      INSERT INTO ticket_scan_attempts (id, ticket_id, ticket_type_id, event_id, outcome, scanned_by)
      VALUES (${crypto.randomUUID()}, ${input.ticketId}, ${input.ticketTypeId}, ${input.eventId}, ${input.outcome}, ${input.scannedBy})`)
  } catch {
    // Table not created yet.
  }
}

export async function logScanOverride(db: Db, input: { ticketId: string; ticketTypeId: string; eventId: string; adminEmail: string; reason: string }) {
  await db.$executeRaw(Prisma.sql`
    INSERT INTO ticket_scan_overrides (id, ticket_id, ticket_type_id, event_id, admin_email, reason)
    VALUES (${crypto.randomUUID()}, ${input.ticketId}, ${input.ticketTypeId}, ${input.eventId}, ${input.adminEmail}, ${input.reason.slice(0, 500)})`)
}

export type TypeScanStats = { expiredAttempts: number; notOpenAttempts: number; overrides: number }

/** Window rejections and admin overrides per ticket type for one event. Zeros if the tables are missing. */
export async function loadTypeScanStats(db: Db, eventId: string): Promise<Map<string, TypeScanStats>> {
  const out = new Map<string, TypeScanStats>()
  const get = (id: string) => {
    if (!out.has(id)) out.set(id, { expiredAttempts: 0, notOpenAttempts: 0, overrides: 0 })
    return out.get(id)!
  }
  try {
    const attempts = await db.$queryRaw<{ ticket_type_id: string; outcome: string; n: bigint }[]>(Prisma.sql`
      SELECT ticket_type_id, outcome, COUNT(*) AS n FROM ticket_scan_attempts WHERE event_id = ${eventId} GROUP BY ticket_type_id, outcome`)
    for (const row of attempts) {
      if (row.outcome === 'expired') get(row.ticket_type_id).expiredAttempts = Number(row.n)
      if (row.outcome === 'not_open') get(row.ticket_type_id).notOpenAttempts = Number(row.n)
    }
    const overrides = await db.$queryRaw<{ ticket_type_id: string; n: bigint }[]>(Prisma.sql`
      SELECT ticket_type_id, COUNT(*) AS n FROM ticket_scan_overrides WHERE event_id = ${eventId} GROUP BY ticket_type_id`)
    for (const row of overrides) get(row.ticket_type_id).overrides = Number(row.n)
  } catch {
    // Tables not created yet.
  }
  return out
}

/** "Valid until 10:30 PM" per ticket type (only restricted ones), each in its own venue time zone. */
export async function entryLabels(db: Db, items: { ticketTypeId: string; timeZone: string | null | undefined }[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const ids = Array.from(new Set(items.map((item) => item.ticketTypeId)))
  const rules = await loadTypeScanRules(db, ids)
  for (const item of items) {
    const rule = rules.get(item.ticketTypeId)
    if (!rule || out.has(item.ticketTypeId)) continue
    const label = customerValidLabel(rule, item.timeZone || 'America/Chicago')
    if (label) out.set(item.ticketTypeId, label)
  }
  return out
}

/** "Ladies Free RSVP · Valid until 11:00 PM" on tickets, wallet passes and emails. */
export function withEntryLabel(name: string, label: string | undefined): string {
  return label ? `${name} · ${label}` : name
}

/** Same as entryLabels, keyed by ticket id, for callers that only have ticket ids. Empty on any error. */
export async function entryLabelsForTickets(db: Db, ticketIds: string[], timeZone: string | null | undefined): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (ticketIds.length === 0) return out
  try {
    const rows = await db.ticket.findMany({ where: { id: { in: ticketIds } }, select: { id: true, ticketTypeId: true } })
    const labels = await entryLabels(db, rows.map((row) => ({ ticketTypeId: row.ticketTypeId, timeZone })))
    for (const row of rows) {
      const label = labels.get(row.ticketTypeId)
      if (label) out.set(row.id, label)
    }
  } catch {
    // Never block an email or a pass.
  }
  return out
}
