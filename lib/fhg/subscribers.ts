import { cleanCity, mergeCities } from '@/lib/accounts/brevo-contact'
import { getPrisma } from '@/lib/tickets/db'
import { syncBuyerToLaylo } from '@/lib/tickets/laylo'
import { isOwner, ownerName, type OwnerSlug } from './brands'

/**
 * Newsletter sign-ups. People go only on the lists of the brands they picked, email and texts are separate
 * choices, and an existing contact's unsubscribe, name or phone is never overwritten.
 */
export type Subscriber = { email: string; first_name: string; phone: string | null; city: string | null; brands: string[]; email_consent: boolean; sms_consent: boolean }
export type SubscriberRow = Subscriber & { sync_status: string; sync_note: string | null; sync_attempts: number; created_at: Date }

const LIST_ENV: Record<OwnerSlug, string> = {
  lovenrnb: 'BREVO_LIST_ID', offthewall: 'BREVO_LIST_ID_OFFTHEWALL', closequarterz: 'BREVO_LIST_ID_CLOSEQUARTERZ', 'djeze-and-friends': 'BREVO_LIST_ID_DJEZE',
  'fifty-fridays': 'BREVO_LIST_ID_FIFTYFRIDAYS', 'fifty-hospitality': 'BREVO_LIST_ID_FIFTY',
}
const DROP_ENV: Partial<Record<OwnerSlug, string>> = { 'fifty-fridays': 'LAYLO_DROP_ID_FIFTYFRIDAYS', 'fifty-hospitality': 'LAYLO_DROP_ID_FIFTY', lovenrnb: 'LAYLO_DROP_ID' }

/** Lists for exactly the brands picked. A brand without its own list is noted, never swapped for another list. */
export function listsFor(brands: string[], env: Record<string, string | undefined>): { ids: number[]; missing: string[] } {
  const ids: number[] = [], missing: string[] = []
  for (const b of brands.filter(isOwner)) {
    const v = env[LIST_ENV[b]]
    if (v && /^\d+$/.test(v)) ids.push(Number(v)); else missing.push(ownerName(b))
  }
  return { ids: [...new Set(ids)], missing }
}

const e164 = (phone: string | null) => {
  const d = (phone ?? '').replace(/\D/g, '')
  return d.length === 10 ? `+1${d}` : d.length === 11 && d.startsWith('1') ? `+${d}` : null
}

export async function pushSubscriber(s: Subscriber, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch, laylo: typeof syncBuyerToLaylo = syncBuyerToLaylo): Promise<{ ok: boolean; note: string | null }> {
  const notes: string[] = []
  let ok = true
  if (s.email_consent) {
    const r = await pushBrevo(s, env, fetchImpl)
    ok = r.ok; if (r.note) notes.push(r.note)
  }
  const phone = s.sms_consent ? e164(s.phone) : null
  if (phone) {
    // One Laylo sign-up per brand picked, on that brand's own drop. LoveNRnB is the Laylo account itself, so it needs
    // no drop. A brand without a drop is noted, never swapped for LoveNRnB.
    for (const b of s.brands.filter(isOwner)) {
      const drop = DROP_ENV[b] ? env[DROP_ENV[b]!] : undefined
      if (!drop && b !== 'lovenrnb') { notes.push(`No Laylo drop set up for ${ownerName(b)}`); continue }
      const r = await laylo({ email: '', name: s.first_name, phone }, drop)
      if (r.skipped) notes.push('Laylo is not connected')
      else if (!r.ok) { ok = false; notes.push(`Laylo: ${r.error ?? 'failed'}`) }
    }
  }
  return { ok, note: notes.join('. ').slice(0, 300) || null }
}

async function pushBrevo(s: Subscriber, env: Record<string, string | undefined>, fetchImpl: typeof fetch): Promise<{ ok: boolean; note: string | null }> {
  const key = env.BREVO_API_KEY
  if (!key) return { ok: false, note: 'Brevo is not connected' }
  const { ids, missing } = listsFor(s.brands, env)
  const missed = missing.length ? `No Brevo list set up for ${missing.join(', ')}` : null
  const headers = { accept: 'application/json', 'content-type': 'application/json', 'api-key': key }
  const found = await fetchImpl(`https://api.brevo.com/v3/contacts/${encodeURIComponent(s.email)}`, { headers })
  if (!found.ok && found.status !== 404) return { ok: false, note: `Brevo lookup failed (${found.status})` }
  const current = found.ok ? (await found.json().catch(() => null)) as { emailBlacklisted?: boolean; attributes?: Record<string, unknown> } | null : null
  if (current?.emailBlacklisted) return { ok: true, note: 'Already unsubscribed in Brevo, so not added' }
  const have = current?.attributes ?? {}
  const base: Record<string, unknown> = {}
  const city = mergeCities(have.CITY, cleanCity(s.city)); if (city) base.CITY = city
  if (!have.FIRSTNAME) base.FIRSTNAME = s.first_name
  const sms = s.sms_consent ? e164(s.phone) : null
  if (!have.SMS && sms) base.SMS = sms
  const names = s.brands.filter(isOwner).map(ownerName)
  const interests = [...new Set([...String(have.BRAND_INTERESTS ?? '').split(',').map((x) => x.trim()).filter(Boolean), ...names])].join(', ')
  const send = (attributes: Record<string, unknown>) => fetchImpl('https://api.brevo.com/v3/contacts', {
    method: 'POST', headers, body: JSON.stringify({ email: s.email, updateEnabled: true, attributes, ...(ids.length ? { listIds: ids } : {}) }),
  })
  let res = await send({ ...base, BRAND_INTERESTS: interests })
  // Brevo refuses a phone another contact already has, or an attribute that hasn't been created yet.
  if (res.status === 400) { delete base.SMS; res = await send(base) }
  return res.ok ? { ok: true, note: missed } : { ok: false, note: `Brevo error ${res.status}` }
}

/**
 * Saves first, so a Brevo or Laylo outage never loses a sign-up. The row shows everything a person has said yes to.
 * "pending" holds each sign-up exactly as it was made until it goes through, so texting consent for one brand is
 * never sent on for another.
 */
export async function saveSubscriber(s: Subscriber): Promise<void> {
  await getPrisma().$executeRaw`
    INSERT INTO fhg_subscribers (email, first_name, phone, city, brands, email_consent, sms_consent, pending)
    VALUES (${s.email}, ${s.first_name}, ${s.phone}, ${s.city}, ${s.brands}::text[], ${s.email_consent}, ${s.sms_consent}, ${JSON.stringify([s])}::jsonb)
    ON CONFLICT (email) DO UPDATE SET phone = COALESCE(EXCLUDED.phone, fhg_subscribers.phone), city = COALESCE(EXCLUDED.city, fhg_subscribers.city),
      brands = ARRAY(SELECT DISTINCT x FROM unnest(fhg_subscribers.brands || EXCLUDED.brands) x),
      email_consent = fhg_subscribers.email_consent OR EXCLUDED.email_consent, sms_consent = fhg_subscribers.sms_consent OR EXCLUDED.sms_consent,
      pending = fhg_subscribers.pending || EXCLUDED.pending, consent_at = now(), sync_status = 'pending', sync_attempts = 0, updated_at = now()`
}

export async function syncSubscriber(email: string, push = pushSubscriber): Promise<void> {
  const [row] = await getPrisma().$queryRaw<{ pending: Subscriber[] }[]>`SELECT pending FROM fhg_subscribers WHERE email = ${email}`
  if (!row?.pending.length) return
  const left: Subscriber[] = [], notes: string[] = []
  for (const s of row.pending) {
    const r = await push(s).catch((e: unknown) => ({ ok: false, note: e instanceof Error ? e.message.slice(0, 200) : 'Network error' }))
    if (!r.ok) left.push(s)
    if (r.note && !notes.includes(r.note)) notes.push(r.note)
  }
  // A sign-up made while this one was sending stays waiting for the next run.
  await getPrisma().$executeRaw`
    UPDATE fhg_subscribers SET sync_attempts = sync_attempts + 1, sync_note = ${notes.join('. ').slice(0, 300) || null}, updated_at = now(),
      pending = ${JSON.stringify(left)}::jsonb || COALESCE((SELECT jsonb_agg(v ORDER BY n) FROM jsonb_array_elements(pending) WITH ORDINALITY e(v, n) WHERE n > ${row.pending.length}), '[]'::jsonb),
      sync_status = CASE WHEN ${left.length === 0} AND jsonb_array_length(pending) <= ${row.pending.length} THEN 'done' WHEN sync_attempts >= 5 THEN 'failed' ELSE 'pending' END WHERE email = ${email}`
}

/** Daily retry of sign-ups that did not reach Brevo or Laylo. */
export async function retrySubscribers(limit = 50): Promise<number> {
  const rows = await getPrisma().$queryRaw<{ email: string }[]>`SELECT email FROM fhg_subscribers WHERE sync_status = 'pending' ORDER BY updated_at LIMIT ${limit}`.catch(() => [])
  for (const r of rows) await syncSubscriber(r.email)
  return rows.length
}

export async function listSubscribers(): Promise<SubscriberRow[]> {
  try {
    return await getPrisma().$queryRaw<SubscriberRow[]>`SELECT email, first_name, phone, city, brands, email_consent, sms_consent, sync_status, sync_note, sync_attempts, created_at FROM fhg_subscribers ORDER BY created_at DESC LIMIT 1000`
  } catch { return [] }
}
