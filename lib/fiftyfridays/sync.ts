import { Prisma } from '@prisma/client'
import { cleanCity, mergeCities } from '@/lib/accounts/brevo-contact'
import { splitPersonName } from '@/lib/tickets/buyer'
import { getPrisma } from '@/lib/tickets/db'
import { syncBuyerToLaylo } from '@/lib/tickets/laylo'
import { FF } from './config'

/**
 * Brevo / Laylo queue. A failure here can never touch a booking. Without consent nothing is sent at all, and an
 * existing contact's unsubscribe, name and other attributes are never overwritten.
 */
export type SyncOutcome = { status: 'done' | 'skipped' | 'retry'; note: string | null }
export const MAX_ATTEMPTS = 6

type JobRow = { id: string; provider: 'brevo' | 'laylo'; attempts: number; kind: string; name: string; email: string; phone: string | null; email_consent: boolean; sms_consent: boolean; visits: bigint; last_visit: Date | null; bstatus: string }

const e164 = (phone: string | null) => {
  const d = (phone ?? '').replace(/\D/g, '')
  return d.length === 10 ? `+1${d}` : d.length === 11 && d.startsWith('1') ? `+${d}` : null
}

export async function pushBrevo(job: Omit<JobRow, 'id' | 'provider' | 'attempts'>, env: Record<string, string | undefined>, fetchImpl: typeof fetch = fetch): Promise<SyncOutcome> {
  if (!job.email_consent) return { status: 'skipped', note: 'No email consent' }
  const key = env.BREVO_API_KEY
  if (!key) return { status: 'retry', note: 'BREVO_API_KEY is not set' }
  const headers = { accept: 'application/json', 'content-type': 'application/json', 'api-key': key }
  const found = await fetchImpl(`https://api.brevo.com/v3/contacts/${encodeURIComponent(job.email)}`, { headers })
  if (!found.ok && found.status !== 404) return { status: 'retry', note: `Brevo lookup failed (${found.status})` }
  const current = found.ok ? (await found.json().catch(() => null)) as { emailBlacklisted?: boolean; attributes?: Record<string, unknown> } | null : null
  if (current?.emailBlacklisted) return { status: 'skipped', note: 'Contact is unsubscribed in Brevo' }
  const have = current?.attributes ?? {}
  const person = splitPersonName(job.name)
  const add = (k: string, value: string) => {
    const list = String(have[k] ?? '').split(',').map((x) => x.trim()).filter(Boolean)
    return list.includes(value) ? list.join(', ') : [...list, value].join(', ')
  }
  const base: Record<string, unknown> = { CITY: mergeCities(have.CITY, cleanCity(FF.venue.city)) }
  if (!have.FIRSTNAME && person.firstName) base.FIRSTNAME = person.firstName
  if (!have.LASTNAME && person.lastName) base.LASTNAME = person.lastName
  const sms = job.sms_consent ? e164(job.phone) : null
  if (!have.SMS && sms) base.SMS = sms
  // These need matching attributes created in Brevo once. Until then the contact still syncs without them.
  const extra: Record<string, unknown> = {
    ORGANIZATION: add('ORGANIZATION', FF.organization), EXPERIENCE: add('EXPERIENCE', FF.name),
    FF_TYPE: add('FF_TYPE', ({ ladies_rsvp: 'Ladies RSVP', section: 'Section', celebration: 'Celebration', admission: 'Paid ticket' } as Record<string, string>)[job.kind] ?? 'Guest'),
    FF_VISITS: Number(job.visits), ...(job.last_visit ? { FF_LAST_VISIT: job.last_visit.toISOString().slice(0, 10) } : {}),
  }
  const listIds = [env.BREVO_LIST_ID, env.BREVO_LIST_ID_FIFTYFRIDAYS].filter((x): x is string => !!x && /^\d+$/.test(x)).map(Number)
  const send = (attributes: Record<string, unknown>) => fetchImpl('https://api.brevo.com/v3/contacts', {
    method: 'POST', headers, body: JSON.stringify({ email: job.email, updateEnabled: true, attributes, ...(listIds.length ? { listIds } : {}) }),
  })
  let res = await send({ ...base, ...extra })
  if (res.ok) return { status: 'done', note: null }
  if (res.status !== 400) return { status: 'retry', note: `Brevo error ${res.status}` }
  const first = (await res.text().catch(() => '')).slice(0, 160)
  delete base.SMS
  res = await send(base)
  return res.ok ? { status: 'done', note: `Synced without extra fields. Brevo said: ${first}` } : { status: 'retry', note: `Brevo error ${res.status}: ${first}` }
}

/** Laylo takes one identifier and has no segments or tags in the API we use: the drop id is the only grouping. */
export async function pushLaylo(job: Pick<JobRow, 'email' | 'phone' | 'name' | 'email_consent' | 'sms_consent'>, env: Record<string, string | undefined>, send = syncBuyerToLaylo): Promise<SyncOutcome> {
  const phone = job.sms_consent ? e164(job.phone) : null
  if (!phone && !job.email_consent) return { status: 'skipped', note: 'No marketing consent' }
  const r = await send({ email: phone ? '' : job.email, name: job.name, phone }, env.LAYLO_DROP_ID_FIFTYFRIDAYS)
  if (r.ok) return { status: 'done', note: null }
  return { status: 'retry', note: r.skipped ? 'LAYLO_API_TOKEN is not set' : r.error ?? 'Laylo error' }
}

/** Runs due jobs. Rows are claimed with SKIP LOCKED, so two runs at once never send the same job twice. */
export async function runSyncJobs(limit = 25, fetchImpl: typeof fetch = fetch, laylo = syncBuyerToLaylo): Promise<{ done: number; skipped: number; retry: number; failed: number }> {
  const db = getPrisma()
  const totals = { done: 0, skipped: 0, retry: 0, failed: 0 }
  const claimed = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    UPDATE marketing_sync_jobs SET status = 'running', attempts = attempts + 1, updated_at = now() WHERE id IN (
      SELECT id FROM marketing_sync_jobs WHERE (status = 'pending' AND next_attempt_at <= now()) OR (status = 'running' AND updated_at < now() - interval '10 minutes')
      ORDER BY next_attempt_at LIMIT ${limit} FOR UPDATE SKIP LOCKED) RETURNING id`)
  if (claimed.length === 0) return totals
  const jobs = await db.$queryRaw<JobRow[]>(Prisma.sql`
    SELECT j.id, j.provider, j.attempts, b.kind, b.name, b.email, b.phone, b.email_consent, b.sms_consent, b.status AS bstatus,
      (SELECT COUNT(DISTINCT v.session_id) FROM experience_bookings v WHERE v.email = b.email AND v.status = 'checked_in') AS visits,
      (SELECT MAX(s.session_date) FROM experience_bookings v JOIN experience_sessions s ON s.id = v.session_id WHERE v.email = b.email AND v.status = 'checked_in') AS last_visit
    FROM marketing_sync_jobs j JOIN experience_bookings b ON b.id = j.booking_id WHERE j.id IN (${Prisma.join(claimed.map((c) => c.id))})`)
  for (const job of jobs) {
    let out: SyncOutcome
    try {
      out = job.provider === 'brevo' ? await pushBrevo(job, process.env, fetchImpl) : await pushLaylo(job, process.env, laylo)
    } catch (error) {
      out = { status: 'retry', note: error instanceof Error ? error.message.slice(0, 160) : 'Network error' }
    }
    const status = out.status === 'retry' ? (job.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending') : out.status
    totals[out.status === 'retry' ? (status === 'failed' ? 'failed' : 'retry') : out.status] += 1
    await db.$executeRaw(Prisma.sql`UPDATE marketing_sync_jobs SET status = ${status}, note = ${out.note}, next_attempt_at = now() + make_interval(mins => ${2 ** job.attempts * 5}::int), updated_at = now() WHERE id = ${job.id}`)
  }
  return totals
}

/** After a night: refresh visit counts in Brevo for everyone who checked in and said yes to email. */
export async function queueAttendance(sessionId: string): Promise<void> {
  await getPrisma().$executeRaw(Prisma.sql`
    INSERT INTO marketing_sync_jobs (id, dedupe_key, provider, booking_id)
    SELECT gen_random_uuid()::text, 'brevo:attended:' || id, 'brevo', id FROM experience_bookings WHERE session_id = ${sessionId} AND status = 'checked_in' AND email_consent
    ON CONFLICT (dedupe_key) DO NOTHING`)
}

