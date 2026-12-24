import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { getPrisma, type Tx } from '@/lib/tickets/db'
import { savePerPersonLimit } from '@/lib/tickets/per-person'
import { saveTypeScanRule } from '@/lib/tickets/type-scan-window'
import { DEFAULT_SETTINGS, FF, FF_EVENT_PREFIX, LADIES_KEY, OWNER_SECTIONS, parseSettings, PLAN_BY_CODE, PLAN_SECTIONS, TONES, type SessionSettings } from './config'
import { bookingFridays, clockLabel, fridayLabel, localDate, nightTime } from './time'

/** FIFTY FRIDAYS tables (20261228000000_fifty_fridays). Everything is server-side raw SQL. */
type Db = Tx | ReturnType<typeof getPrisma>

export type Experience = {
  id: string; status: 'draft' | 'live'; paused: boolean; startDate: string; bookingWeeks: number; venueId: string | null; template: SessionSettings
}
export type Session = {
  id: string; date: string; eventId: string; status: 'open' | 'closed' | 'canceled'; settings: SessionSettings
}

const date = (d: Date) => d.toISOString().slice(0, 10)

/** null = the SQL has not been run yet. */
export async function loadExperience(db: Db = getPrisma()): Promise<Experience | null> {
  let rows: { id: string; status: 'draft' | 'live'; paused: boolean; start_date: Date; booking_weeks: number; venue_id: string | null; template: unknown }[]
  try {
    rows = await db.$queryRaw(Prisma.sql`SELECT * FROM recurring_experiences WHERE id = ${FF.id}`)
  } catch (error) {
    if (/does not exist/i.test(String(error))) return null
    throw error
  }
  const r = rows[0]
  if (!r) {
    await db.$executeRaw(Prisma.sql`
      INSERT INTO recurring_experiences (id, slug, name, organization, timezone, start_date, booking_weeks, template)
      VALUES (${FF.id}, ${FF.slug}, ${FF.name}, ${FF.organization}, ${FF.timeZone}, ${FF.startDate}::date, ${FF.bookingWeeks}, ${JSON.stringify(DEFAULT_SETTINGS)}::jsonb)
      ON CONFLICT DO NOTHING`)
    return { id: FF.id, status: 'draft', paused: false, startDate: FF.startDate, bookingWeeks: FF.bookingWeeks, venueId: null, template: DEFAULT_SETTINGS }
  }
  return { id: r.id, status: r.status, paused: r.paused, startDate: date(r.start_date), bookingWeeks: r.booking_weeks, venueId: r.venue_id, template: parseSettings(r.template) }
}

type SessionRow = { id: string; session_date: Date; event_id: string; status: Session['status']; settings: unknown }
const toSession = (r: SessionRow): Session => ({ id: r.id, date: date(r.session_date), eventId: r.event_id, status: r.status, settings: parseSettings(r.settings) })

export async function loadSessions(db: Db = getPrisma()): Promise<Session[]> {
  return (await db.$queryRaw<SessionRow[]>(Prisma.sql`SELECT * FROM experience_sessions WHERE experience_id = ${FF.id} ORDER BY session_date`)).map(toSession)
}
export async function sessionByDate(d: string, db: Db = getPrisma()): Promise<Session | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null
  const rows = await db.$queryRaw<SessionRow[]>(Prisma.sql`SELECT * FROM experience_sessions WHERE experience_id = ${FF.id} AND session_date = ${d}::date`)
  return rows[0] ? toSession(rows[0]) : null
}
export async function sessionByEvent(eventId: string, db: Db = getPrisma()): Promise<Session | null> {
  const rows = await db.$queryRaw<SessionRow[]>(Prisma.sql`SELECT * FROM experience_sessions WHERE event_id = ${eventId}`)
  return rows[0] ? toSession(rows[0]) : null
}

export async function audit(actor: string, action: string, target: string | null, detail: unknown = null, db: Db = getPrisma()): Promise<void> {
  await db.$executeRaw(Prisma.sql`
    INSERT INTO experience_audit_log (id, experience_id, actor, action, target, detail)
    VALUES (${crypto.randomUUID()}, ${FF.id}, ${actor}, ${action}, ${target}, ${detail === null ? null : JSON.stringify(detail)}::jsonb)`)
}

function eventState(live: boolean, status: Session['status']) {
  if (status === 'canceled') return { status: 'cancelled' as const, salesMode: 'off' as const }
  if (!live) return { status: 'draft' as const, salesMode: 'off' as const }
  return { status: 'published' as const, salesMode: status === 'open' ? 'onsale' as const : 'off' as const }
}

export async function syncEventState(session: Pick<Session, 'eventId' | 'status'>, live: boolean, db: Db = getPrisma()): Promise<void> {
  await db.event.update({ where: { id: session.eventId }, data: eventState(live, session.status) })
}

export class SettingsError extends Error {}

/** Writes one Friday's event, admission tickets and sections from its settings. Used to create and to edit. */
async function writeCatalog(tx: Tx, session: { id: string; date: string; eventId: string }, settings: SessionSettings): Promise<void> {
  const doors = nightTime(session.date, settings.doors)
  const close = nightTime(session.date, settings.close)
  if (close <= doors) throw new SettingsError('Closing time has to be after doors.')
  // The database is a network trip away, so everything that can go in one statement does.
  const sectionGroup = (bottles: number) => `Sections · ${bottles} bottle minimum`
  const groups = new Map((await tx.ticketGroup.findMany({ where: { eventId: session.eventId } })).map((g) => [g.name, g.id]))
  const wanted: [string, number][] = [['RSVP', 0], ['Admission', 1], ...[2, 3, 4, 5].map((n): [string, number] => [sectionGroup(n), n])]
  const missing = wanted.filter(([name]) => !groups.has(name)).map(([name, sortOrder]) => ({ id: crypto.randomUUID(), eventId: session.eventId, name, sortOrder }))
  if (missing.length) await tx.ticketGroup.createMany({ data: missing })
  for (const g of missing) groups.set(g.name, g.id)
  const existing = new Map((await tx.$queryRaw<{ key: string; ticket_type_id: string }[]>(Prisma.sql`SELECT key, ticket_type_id FROM session_admissions WHERE session_id = ${session.id}`)).map((r) => [r.key, r.ticket_type_id]))
  for (const [i, a] of settings.admissions.entries()) {
    const id = existing.get(a.key)
    // No approved price: the ticket is never created, or is taken off sale if it was.
    if (a.priceCents === null) {
      if (id) await tx.ticketType.update({ where: { id }, data: { isActive: false } })
      continue
    }
    const cutoff = a.validUntil ? nightTime(session.date, a.validUntil) : null
    if (cutoff && (cutoff <= doors || cutoff > close)) throw new SettingsError(`${a.name}: the cutoff has to be between doors and close.`)
    const data = {
      name: a.name,
      description: a.eligibility,
      kind: a.audience === 'staff' ? 'comp' as const : a.key === 'early' ? 'early_bird' as const : 'ga' as const,
      priceCents: a.priceCents,
      inventoryCap: a.cap,
      isActive: true,
      // A free RSVP can be claimed through its last valid minute.
      saleEndsAt: cutoff ? new Date(cutoff.getTime() + 60_000) : close,
      maxPerOrder: a.priceCents === 0 ? 1 : 8,
      sortOrder: i,
      groupId: groups.get(a.priceCents === 0 ? 'RSVP' : 'Admission')!,
    }
    let typeId = id
    if (typeId) {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM ticket_types WHERE id = ${typeId} FOR UPDATE`)
      const now = await tx.ticketType.findUniqueOrThrow({ where: { id: typeId } })
      if (a.cap < now.soldCount) throw new SettingsError(`${a.name}: ${now.soldCount} are already claimed, so the limit can't go below that.`)
      if (now.soldCount > 0) {
        const [rule] = await tx.$queryRaw<{ scan_restricted: boolean; scan_cutoff_at: Date | null }[]>(Prisma.sql`SELECT scan_restricted, scan_cutoff_at FROM ticket_types WHERE id = ${typeId}`)
        const old = rule?.scan_restricted ? rule.scan_cutoff_at : null
        if (cutoff && (!old || cutoff < old)) throw new SettingsError(`${a.name}: guests already hold tickets valid ${old ? 'later than that' : 'all night'}. The cutoff can only be moved later.`)
      }
      await tx.ticketType.update({ where: { id: typeId }, data })
    } else {
      typeId = (await tx.ticketType.create({ data: { eventId: session.eventId, admits: 1, bundleSize: 1, minPerOrder: 1, ...data } })).id
      await tx.$executeRaw(Prisma.sql`INSERT INTO session_admissions (session_id, key, ticket_type_id) VALUES (${session.id}, ${a.key}, ${typeId})`)
    }
    if (a.key === LADIES_KEY) await savePerPersonLimit(tx, typeId, 1)
    await saveTypeScanRule(tx, typeId, {
      restricted: cutoff !== null, opensAt: null, cutoffAt: cutoff, overrideAllowed: false,
      message: cutoff && a.validUntil ? `${a.name.toUpperCase()} EXPIRED at ${clockLabel(a.validUntil)}. Paid admission is required: lovenrnb.com/fiftyfridays` : null,
    })
  }

  const rows = await tx.$queryRaw<{ code: string; id: string; sold_count: number }[]>(Prisma.sql`
    SELECT s.code, t.id, t.sold_count FROM session_sections s JOIN ticket_types t ON t.id = s.ticket_type_id WHERE s.session_id = ${session.id} ORDER BY t.id FOR UPDATE OF t`)
  const known = new Map(rows.map((r) => [r.code, r]))
  const isBlocked = (code: string) => settings.blockedSections.includes(code)
  const data = (bottles: number, blocked: boolean) => ({
    description: `Reservation fee only. Bottles are not included: a ${bottles} bottle minimum is bought at the venue. Taxes, gratuity and venue charges may apply. Entry for up to ${settings.sectionGuests} guests.`,
    priceCents: settings.sectionFeeCents, isActive: !blocked, saleEndsAt: close, admits: settings.sectionGuests, bundleSize: 1,
  })
  const reserved = PLAN_SECTIONS.find((p) => !OWNER_SECTIONS.includes(p.code) && isBlocked(p.code) && (known.get(p.code)?.sold_count ?? 0) > 0)
  if (reserved) throw new SettingsError(`Section ${reserved.code} is reserved. Release it before blocking it.`)
  // A reserved section keeps the terms it was sold with, so only unsold ones change.
  const open = PLAN_SECTIONS.filter((p) => known.get(p.code)?.sold_count === 0)
  for (const bottles of new Set(open.map((p) => TONES[p.tone].bottles))) for (const blocked of [false, true]) {
    const ids = open.filter((p) => TONES[p.tone].bottles === bottles && isBlocked(p.code) === blocked).map((p) => known.get(p.code)!.id)
    if (ids.length === 0) continue
    await tx.ticketType.updateMany({ where: { id: { in: ids } }, data: data(bottles, blocked) })
    await tx.$executeRaw(Prisma.sql`UPDATE session_sections SET guests = ${settings.sectionGuests}, blocked = ${blocked} WHERE session_id = ${session.id} AND ticket_type_id IN (${Prisma.join(ids)})`)
  }
  const add = PLAN_SECTIONS.flatMap((p, i) => (known.has(p.code) ? [] : [{ p, i, id: crypto.randomUUID(), bottles: TONES[p.tone].bottles }]))
  if (add.length) {
    await tx.ticketType.createMany({
      data: add.map(({ p, i, id, bottles }) => ({
        id, eventId: session.eventId, name: `Section ${p.code} · ${bottles} bottle minimum`, kind: 'vip' as const, isTable: true, inventoryCap: 1, minPerOrder: 1, maxPerOrder: 1,
        sortOrder: 100 + i, groupId: groups.get(sectionGroup(bottles))!, ...data(bottles, isBlocked(p.code)),
      })),
    })
    await tx.$executeRaw(Prisma.sql`INSERT INTO session_sections (session_id, code, ticket_type_id, bottle_minimum, guests, blocked)
      VALUES ${Prisma.join(add.map(({ p, id, bottles }) => Prisma.sql`(${session.id}, ${p.code}, ${id}, ${bottles}, ${settings.sectionGuests}, ${isBlocked(p.code)})`))}`)
  }
  await tx.event.update({
    where: { id: session.eventId },
    data: {
      name: settings.title ? `${FF.name}: ${settings.title}` : FF.name, startsAt: doors, doorsAt: doors, endsAt: close,
      heroImageUrl: settings.flyerUrl, description: `${fridayLabel(session.date)} at ${FF.venue.name}.${settings.guests ? ` ${settings.guests}` : ''}`,
    },
  })
}

async function supremeVenueId(tx: Tx): Promise<string> {
  const v = FF.venue
  const found = await tx.venue.findFirst({ where: { name: { equals: v.name, mode: 'insensitive' }, address: { startsWith: '1515 Pease', mode: 'insensitive' } } })
  return found?.id ?? (await tx.venue.create({ data: { ...v, timezone: FF.timeZone } })).id
}

/** The Fridays open to the public right now. One scheduled further out stays hidden until its turn. */
export const openDates = (exp: Pick<Experience, 'startDate' | 'bookingWeeks'>, now = new Date()): string[] => bookingFridays({ now, startDate: exp.startDate, weeks: exp.bookingWeeks })

/**
 * Makes sure every Friday in the booking window exists. Safe to run any number of times and at the same moment
 * from several places: one lock per run, and one row per date enforced by the database.
 */
export async function ensureSessions(now = new Date()): Promise<{ created: string[] }> {
  const created: string[] = []
  const start = await loadExperience()
  if (!start) return { created }
  // Fridays made before the owner's section was set aside: take it off sale there too.
  await getPrisma().$executeRaw(Prisma.sql`
    WITH mine AS (UPDATE session_sections SET blocked = true WHERE code IN (${Prisma.join([...OWNER_SECTIONS])}) AND NOT blocked RETURNING ticket_type_id)
    UPDATE ticket_types SET is_active = false WHERE id IN (SELECT ticket_type_id FROM mine)`)
  // A ticket type that was dropped from the lineup comes off sale everywhere. Sold ones stay valid.
  await getPrisma().$executeRaw(Prisma.sql`
    UPDATE ticket_types SET is_active = false WHERE is_active AND id IN (SELECT ticket_type_id FROM session_admissions WHERE key NOT IN (${Prisma.join(DEFAULT_SETTINGS.admissions.map((x) => x.key))}))`)
  if (start.paused) return { created }
  for (const day of bookingFridays({ now, startDate: start.startDate, weeks: start.bookingWeeks })) {
    if (await sessionByDate(day)) continue
    const made = await getPrisma().$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${FF.id}))`)
      const exp = await loadExperience(tx)
      if (!exp || exp.paused || await sessionByDate(day, tx)) return false
      const venueId = exp.venueId ?? await supremeVenueId(tx)
      if (!exp.venueId) await tx.$executeRaw(Prisma.sql`UPDATE recurring_experiences SET venue_id = ${venueId} WHERE id = ${FF.id}`)
      const doors = nightTime(day, exp.template.doors)
      const event = await tx.event.create({
        data: {
          slug: `${FF_EVENT_PREFIX}${day}`, name: FF.name, venueId, startsAt: doors, doorsAt: doors, description: '', agePolicy: FF.agePolicy, ageMinimum: 18,
          confirmation: 'founder_confirmed', feeMode: 'all_in', showGuestlist: false, publishedAt: now, ...eventState(exp.status === 'live', 'open'),
        },
      })
      const id = crypto.randomUUID()
      await tx.$executeRaw(Prisma.sql`INSERT INTO experience_sessions (id, experience_id, session_date, event_id, settings) VALUES (${id}, ${FF.id}, ${day}::date, ${event.id}, ${JSON.stringify(exp.template)}::jsonb)`)
      await tx.$executeRaw(Prisma.sql`INSERT INTO event_host_links (event_id, host_id, role) VALUES (${event.id}, ${FF.hostId}, 'primary') ON CONFLICT DO NOTHING`)
      await writeCatalog(tx, { id, date: day, eventId: event.id }, exp.template)
      return true
    }, { timeout: 30_000, maxWait: 30_000 })
    if (made) created.push(day)
  }
  return { created }
}

/** Edits ONE Friday. Other Fridays and existing bookings are untouched. */
export async function updateSession(session: Session, raw: unknown, actor: string): Promise<void> {
  const next = parseSettings(raw)
  await getPrisma().$transaction(async (tx) => {
    await writeCatalog(tx, session, next)
    await tx.$executeRaw(Prisma.sql`UPDATE experience_sessions SET settings = ${JSON.stringify(next)}::jsonb, updated_at = now() WHERE id = ${session.id}`)
    await audit(actor, 'friday_edited', session.date, { before: session.settings, after: next }, tx)
  }, { timeout: 30_000 })
}

/**
 * Carries a template change onto upcoming Fridays, only when the owner asks for it. A Friday that was edited on
 * its own is left alone and reported. Reserved sections and issued tickets keep their terms (see writeCatalog).
 */
export async function applyTemplate(before: SessionSettings, after: SessionSettings, actor: string, now = new Date()): Promise<{ changed: string[]; skipped: string[] }> {
  const same = (a: SessionSettings, b: SessionSettings) => JSON.stringify(parseSettings(a)) === JSON.stringify(parseSettings(b))
  const today = localDate(now)
  const upcoming = (await loadSessions()).filter((s) => s.date >= today && s.status !== 'canceled')
  const changed: string[] = []
  const skipped: string[] = []
  const todo = upcoming.filter((s) => {
    if (same(s.settings, after)) return false
    if (same(s.settings, before)) return true
    skipped.push(s.date)
    return false
  })
  for (let i = 0; i < todo.length; i += 4) {
    await Promise.all(todo.slice(i, i + 4).map(async (s) => {
      try {
        await updateSession(s, after, actor)
        changed.push(s.date)
      } catch (error) {
        if (!(error instanceof SettingsError)) throw error
        skipped.push(s.date)
      }
    }))
  }
  return { changed: changed.sort(), skipped: skipped.sort() }
}

export async function setSessionStatus(session: Session, status: Session['status'], actor: string): Promise<void> {
  const exp = await loadExperience()
  await getPrisma().$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`UPDATE experience_sessions SET status = ${status}, updated_at = now() WHERE id = ${session.id}`)
    await syncEventState({ eventId: session.eventId, status }, exp?.status === 'live', tx)
    await audit(actor, `friday_${status}`, session.date, null, tx)
  })
}

export async function updateExperience(change: Partial<Pick<Experience, 'status' | 'paused' | 'bookingWeeks' | 'startDate' | 'template'>>, actor: string): Promise<void> {
  const exp = await loadExperience()
  if (!exp) throw new SettingsError('Run the FIFTY FRIDAYS SQL in Neon first.')
  const next = { ...exp, ...change }
  await getPrisma().$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`
      UPDATE recurring_experiences SET status = ${next.status}, paused = ${next.paused}, booking_weeks = ${next.bookingWeeks}, start_date = ${next.startDate}::date,
        template = ${JSON.stringify(parseSettings(next.template))}::jsonb, updated_at = now() WHERE id = ${FF.id}`)
    if (change.status && change.status !== exp.status) for (const s of await loadSessions(tx)) await syncEventState(s, change.status === 'live', tx)
    await audit(actor, 'experience_updated', null, change, tx)
  })
}

export type SectionStatus = 'available' | 'held' | 'pending_payment' | 'pending_approval' | 'reserved' | 'complimentary' | 'checked_in' | 'blocked'
export type SectionState = { code: string; ticketTypeId: string; status: SectionStatus; bottles: number; guests: number; feeCents: number; bookingId: string | null; bookingName: string | null }

/** Live state of all 32 sections for one Friday. An abandoned checkout stops counting once its hold runs out. */
export async function sectionStates(sessionId: string, now = new Date(), db: Db = getPrisma()): Promise<SectionState[]> {
  const rows = await db.$queryRaw<{
    code: string; ticket_type_id: string; blocked: boolean; bottle_minimum: number; guests: number; price_cents: number; sold: boolean
    held: boolean; paying: boolean; booking_id: string | null; kind: string | null; bstatus: string | null; bname: string | null
  }[]>(Prisma.sql`
    SELECT s.code, s.ticket_type_id, s.blocked, s.bottle_minimum, s.guests, t.price_cents, t.sold_count >= t.inventory_cap AS sold,
      EXISTS (SELECT 1 FROM inventory_holds h WHERE h.ticket_type_id = t.id AND h.status = 'active' AND h.stripe_payment_intent_id IS NULL) AS held,
      EXISTS (SELECT 1 FROM inventory_holds h WHERE h.ticket_type_id = t.id AND h.status = 'active' AND h.stripe_payment_intent_id IS NOT NULL AND h.grace_until > ${now}) AS paying,
      b.id AS booking_id, b.kind, b.status AS bstatus, b.name AS bname
    FROM session_sections s JOIN ticket_types t ON t.id = s.ticket_type_id
    LEFT JOIN experience_bookings b ON b.session_id = s.session_id AND b.section_code = s.code AND b.status IN ('pending_approval','confirmed','checked_in')
    WHERE s.session_id = ${sessionId}`)
  const order = new Map(PLAN_SECTIONS.map((p, i) => [p.code, i]))
  return rows.sort((a, b) => order.get(a.code)! - order.get(b.code)!).filter((r) => PLAN_BY_CODE.has(r.code)).map((r) => ({
    code: r.code, ticketTypeId: r.ticket_type_id, bottles: r.bottle_minimum, guests: r.guests, feeCents: r.price_cents, bookingId: r.booking_id, bookingName: r.bname,
    status: r.bstatus === 'checked_in' ? 'checked_in' : r.sold ? (r.kind === 'celebration' ? 'complimentary' : 'reserved')
      : r.bstatus === 'pending_approval' ? 'pending_approval' : r.blocked || OWNER_SECTIONS.includes(r.code) ? 'blocked' : r.paying ? 'pending_payment' : r.held ? 'held' : 'available',
  }))
}

export type AdmissionState = { key: string; ticketTypeId: string; name: string; priceCents: number; cap: number; sold: number; left: number; active: boolean }
export async function admissionStates(sessionId: string, now = new Date(), db: Db = getPrisma()): Promise<AdmissionState[]> {
  const rows = await db.$queryRaw<{ key: string; id: string; name: string; price_cents: number; inventory_cap: number; sold_count: number; is_active: boolean; sale_ends_at: Date | null; held: bigint | null }[]>(Prisma.sql`
    SELECT a.key, t.id, t.name, t.price_cents, t.inventory_cap, t.sold_count, t.is_active, t.sale_ends_at,
      (SELECT SUM(h.admissions) FROM inventory_holds h WHERE h.ticket_type_id = t.id AND h.status = 'active' AND (h.stripe_payment_intent_id IS NULL OR h.grace_until > ${now})) AS held
    FROM session_admissions a JOIN ticket_types t ON t.id = a.ticket_type_id WHERE a.session_id = ${sessionId} ORDER BY t.sort_order`)
  return rows.map((r) => ({
    key: r.key, ticketTypeId: r.id, name: r.name, priceCents: r.price_cents, cap: r.inventory_cap, sold: r.sold_count,
    left: Math.max(0, r.inventory_cap - r.sold_count - Number(r.held ?? 0)), active: r.is_active && (!r.sale_ends_at || r.sale_ends_at > now),
  }))
}
