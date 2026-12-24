'use server'

import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { siteOrigin } from '@/lib/tickets/config'
import { getPrisma } from '@/lib/tickets/db'
import { can, Forbidden, requireCapability, type Capability, type Viewer } from './access'
import { decideCelebration, issueStaffEntry, releaseSection, type BookingResult } from './booking'
import { FF, OWNER_SECTIONS, parseSettings, PLAN_SECTIONS, TARGETS } from './config'
import { fridayLabel } from './time'
import { checkInBooking, doorSession } from './door'
import { COMMISSION_NEXT, DEFAULT_BAR_TERMS, parseBarTerms } from './finance'
import { promoterCorrection } from './promoters'
import { loadFinance } from './reports'
import { applyTemplate, audit, ensureSessions, loadExperience, sessionByDate, SettingsError, setSessionStatus, updateExperience, updateSession, type Session } from './store'
import { runSyncJobs } from './sync'

/**
 * Every portal action. Each one starts by checking the caller's role on the server; what the page shows or hides
 * is never the protection. Forms post back to the tab they came from with a plain message.
 */
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
/** "$1,250.50" → 125050. Blank → null. Throws on anything that is not a clear non-negative amount. */
function money(f: FormData, k: string, label: string): number | null {
  const raw = str(f, k).replace(/[$,\s]/g, '')
  if (!raw) return null
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(raw)) throw new SettingsError(`${label}: enter an amount like 1250.50.`)
  return Math.round(Number(raw) * 100)
}
function whole(f: FormData, k: string, label: string): number | null {
  const raw = str(f, k)
  if (!raw) return null
  if (!/^\d{1,7}$/.test(raw)) throw new SettingsError(`${label}: enter a whole number.`)
  return Number(raw)
}

async function run(f: FormData, caps: Capability[], work: (v: Viewer) => Promise<string>): Promise<never> {
  const base = str(f, 'base') === '/fiftyfridays/team' ? '/fiftyfridays/team' : '/admin/fiftyfridays'
  const tab = str(f, 'tab').replace(/[^a-z]/g, '')
  const q = new URLSearchParams()
  if (/^\d{4}-\d{2}-\d{2}$/.test(str(f, 'date'))) q.set('date', str(f, 'date'))
  try {
    q.set('ok', await work(await requireCapability(...caps)))
  } catch (error) {
    if (!(error instanceof SettingsError) && !(error instanceof Forbidden)) console.error(JSON.stringify({ level: 'error', msg: 'fifty_fridays_action_failed', error: error instanceof Error ? error.message.slice(0, 300) : 'unknown' }))
    q.set('error', error instanceof SettingsError || error instanceof Forbidden || (error instanceof Error && !/prisma|sql|invocation/i.test(error.message)) ? (error as Error).message.slice(0, 300) : 'That did not save. Try again.')
  }
  revalidatePath(base, 'layout')
  redirect(`${base}/${tab}?${q}`)
}
async function friday(f: FormData): Promise<Session> {
  const s = await sessionByDate(str(f, 'date'))
  if (!s) throw new SettingsError('That Friday was not found.')
  return s
}
const must = (r: BookingResult) => { if (!r.ok) throw new SettingsError(r.error) }

export async function goLiveAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    if (!['0', '1'].includes(str(f, 'live'))) throw new SettingsError('Try that again.')
    const live = str(f, 'live') === '1'
    await updateExperience({ status: live ? 'live' : 'draft' }, v.email)
    if (live) await ensureSessions()
    return live ? 'FIFTY FRIDAYS is live. Bookings are open.' : 'FIFTY FRIDAYS is hidden and bookings are off. Existing tickets still work.'
  })
}

export async function scheduleAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    const weeks = whole(f, 'weeks', 'Booking window') ?? 8
    if (weeks < 1 || weeks > 26) throw new SettingsError('The booking window can be 1 to 26 weeks.')
    const start = str(f, 'start')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new SettingsError('Pick a launch date.')
    await updateExperience({ bookingWeeks: weeks, startDate: start, paused: f.get('paused') != null }, v.email)
    const { created } = await ensureSessions()
    return created.length ? `Saved. Added ${created.length} Friday${created.length === 1 ? '' : 's'}.` : 'Saved.'
  })
}

export async function fridayStatusAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    const s = await friday(f)
    const to = str(f, 'to')
    if (to !== 'open' && to !== 'closed' && to !== 'canceled') throw new SettingsError('Pick a status.')
    if (to === 'canceled' && str(f, 'confirm').toUpperCase() !== 'CANCEL') throw new SettingsError('Type CANCEL to cancel this Friday.')
    await setSessionStatus(s, to, v.email)
    return to === 'canceled' ? 'Canceled. Guests are not refunded or emailed automatically: refund paid orders in Stripe and message guests.' : to === 'open' ? 'Bookings are open for this Friday.' : 'Bookings are closed for this Friday.'
  })
}

/** One form for a single Friday and for the template that shapes future Fridays. */
export async function settingsAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    const isTemplate = str(f, 'scope') === 'template'
    const s = isTemplate ? null : await friday(f)
    const exp = await loadExperience()
    const cur = s?.settings ?? exp?.template
    if (!cur) throw new SettingsError('Run the FIFTY FRIDAYS SQL in Neon first.')
    const list = (k: string) => {
      const codes = str(f, k).split(/[\s,]+/).filter(Boolean).map((c) => c.toUpperCase())
      const bad = codes.filter((c) => !PLAN_SECTIONS.some((p) => p.code === c))
      if (bad.length) throw new SettingsError(`Unknown section: ${bad.join(', ')}.`)
      return codes
    }
    const next = {
      ...cur, doors: str(f, 'doors'), close: str(f, 'close'), title: str(f, 'title'), guests: str(f, 'guests'), flyerUrl: str(f, 'flyerUrl') || null, bottleMenuUrl: str(f, 'bottleMenuUrl') || null,
      sectionFeeCents: money(f, 'sectionFee', 'Section fee') ?? cur.sectionFeeCents, sectionGuests: whole(f, 'sectionGuests', 'Guests per section') ?? cur.sectionGuests, blockedSections: list('blocked'),
      admissions: cur.admissions.map((a) => ({
        ...a, priceCents: a.priceCents === 0 ? 0 : money(f, `price_${a.key}`, a.name) || null, cap: whole(f, `cap_${a.key}`, a.name) ?? a.cap, validUntil: str(f, `until_${a.key}`) || null, eligibility: str(f, `rule_${a.key}`) || a.eligibility,
      })),
      celebration: {
        enabled: f.get('celEnabled') != null, requireApproval: f.get('celApproval') != null, sections: list('celSections'), weeklyLimit: whole(f, 'celLimit', 'Celebration sections'),
        minParty: whole(f, 'celParty', 'Smallest party') ?? 1, arriveBy: str(f, 'celArrive') || null, cancellation: str(f, 'celCancel'), noShow: str(f, 'celNoShow'),
      },
      targets: Object.fromEntries(Object.entries(TARGETS).map(([k, d]) => [k, k === 'sectionBarCents' ? money(f, 't_sectionBarCents', 'Bar target') ?? d : whole(f, `t_${k}`, 'Target') ?? d])) as typeof TARGETS,
    }
    if (s) {
      await updateSession(s, next, v.email)
      return 'Saved for this Friday only.'
    }
    await updateExperience({ template: next }, v.email)
    if (f.get('applyAll') == null) return 'Saved. New Fridays will use this. Fridays already on the schedule did not change.'
    const { changed, skipped } = await applyTemplate(cur, parseSettings(next), v.email)
    return `Saved. ${changed.length} scheduled Friday${changed.length === 1 ? '' : 's'} updated.${skipped.length ? ` Not changed, because they have their own settings or bookings: ${skipped.map((d) => fridayLabel(d, 'short')).join(', ')}. Use Weekly schedule, then Edit.` : ''}`
  })
}

export async function blockSectionAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    const s = await friday(f)
    const code = str(f, 'section')
    if (OWNER_SECTIONS.includes(code)) throw new SettingsError(`Section ${code} is the owner's section and never goes on sale.`)
    const set = new Set(s.settings.blockedSections)
    const block = !set.has(code)
    if (block) set.add(code); else set.delete(code)
    await updateSession(s, { ...s.settings, blockedSections: [...set] }, v.email)
    return `Section ${code} is ${block ? 'blocked' : 'back on sale'} for this Friday.`
  })
}
export async function releaseSectionAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    must(await releaseSection(await friday(f), str(f, 'id'), v.email))
    return 'Section released and its QR code turned off. If it was paid, refund it in Stripe if you owe one.'
  })
}
export async function celebrationAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    const decision = str(f, 'decision')
    if (decision !== 'approve' && decision !== 'decline') throw new SettingsError('Pick approve or decline.')
    const yes = decision === 'approve'
    must(await decideCelebration(await friday(f), str(f, 'id'), yes, v.email))
    return yes ? 'Approved. The QR code was emailed to the guest.' : 'Declined. The section is available again. Let the guest know: no email is sent for a decline.'
  })
}

export async function guestlistAction(f: FormData) {
  return run(f, ['guestlist'], async (v) => {
    const s = await friday(f)
    const kind = str(f, 'kind') === 'comp' ? 'comp' as const : 'guestlist' as const
    if (kind === 'comp' && !can(v, 'manage')) throw new Forbidden('Only an admin can give complimentary admission.')
    // A promoter can only ever add to their own list.
    const promoterId = v.role === 'promoter' ? v.promoterId : str(f, 'promoterId') || null
    if (v.role === 'promoter' && !promoterId) throw new Forbidden('Your promoter profile is not set up.')
    must(await issueStaffEntry(s, { kind, name: str(f, 'name'), email: str(f, 'email'), phone: str(f, 'phone') || null, promoterId, actor: v.email }))
    return `${str(f, 'name')} is on the list. Their QR code was emailed.`
  })
}

export async function checkInAction(f: FormData) {
  return run(f, ['door'], async (v) => {
    // Door staff only ever work tonight. An admin can fix an earlier night.
    const s = can(v, 'manage') ? await friday(f) : await doorSession()
    if (!s) throw new SettingsError('There is no FIFTY FRIDAYS tonight.')
    return checkInBooking(s, str(f, 'id'), v.email)
  })
}

export async function memberAction(f: FormData) {
  return run(f, ['members'], async (v) => {
    const db = getPrisma()
    const role = str(f, 'role')
    const email = str(f, 'email').toLowerCase()
    const name = str(f, 'name').slice(0, 80)
    if (!['admin', 'lead', 'promoter', 'door', 'venue'].includes(role)) throw new SettingsError('Pick a role.')
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new SettingsError('Enter a name and a valid email.')
    let promoterId: string | null = null
    if (role === 'promoter') {
      const code = str(f, 'code').toLowerCase()
      if (!/^[a-z0-9_-]{2,40}$/.test(code)) throw new SettingsError('Link code: 2 to 40 letters, numbers, dashes or underscores.')
      const [taken] = await db.$queryRaw<{ id: string; email: string | null }[]>(Prisma.sql`SELECT id, email FROM promoters WHERE code = ${code}`)
      if (taken && taken.email?.toLowerCase() !== email) throw new SettingsError('That link code is taken.')
      promoterId = taken?.id ?? crypto.randomUUID()
      // Default deal: the promoter keeps 100% of the section reservation fee.
      if (!taken) await db.$executeRaw(Prisma.sql`INSERT INTO promoters (id, code, name, email, section_commission_bps) VALUES (${promoterId}, ${code}, ${name}, ${email}, 10000)`)
    }
    await db.$executeRaw(Prisma.sql`
      INSERT INTO experience_members (id, experience_id, role, email, name, promoter_id) VALUES (${crypto.randomUUID()}, ${FF.id}, ${role}, ${email}, ${name}, ${promoterId})
      ON CONFLICT (experience_id, email, role) DO UPDATE SET active = true, name = EXCLUDED.name, promoter_id = COALESCE(EXCLUDED.promoter_id, experience_members.promoter_id)`)
    await audit(v.email, 'member_added', email, { role })
    try {
      const { clerkClient } = await import('@clerk/nextjs/server')
      await (await clerkClient()).invitations.createInvitation({ emailAddress: email, redirectUrl: `${siteOrigin()}/sign-up?redirect_url=/fiftyfridays/team`, notify: true })
      return `${name} was added and emailed an invite.`
    } catch {
      return `${name} was added. No invite email went out (they may already have an account), so send them: ${siteOrigin()}/fiftyfridays/team`
    }
  })
}
export async function memberStatusAction(f: FormData) {
  return run(f, ['members'], async (v) => {
    if (!['0', '1'].includes(str(f, 'active'))) throw new SettingsError('Try that again.')
    const active = str(f, 'active') === '1'
    await getPrisma().$executeRaw(Prisma.sql`UPDATE experience_members SET active = ${active} WHERE id = ${str(f, 'id')} AND experience_id = ${FF.id}`)
    await audit(v.email, active ? 'member_on' : 'member_off', str(f, 'id'))
    return active ? 'Access is back on.' : 'Access is off. It takes effect right away.'
  })
}

export async function attributionAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    await promoterCorrection({ bookingId: str(f, 'id'), promoterId: str(f, 'promoterId') || null, reason: str(f, 'reason'), actor: v.email })
    return 'Promoter credit updated and logged.'
  })
}

/** Moves one promoter's commissions along: earned → approved → paid. Records payment; never sends money. */
export async function commissionAction(f: FormData) {
  return run(f, ['finance'], async (v) => {
    const from = str(f, 'from')
    const to = str(f, 'to')
    if (!COMMISSION_NEXT[from]?.includes(to)) throw new SettingsError('That change is not allowed.')
    const one = str(f, 'id')
    const reference = str(f, 'reference').slice(0, 120)
    if (to === 'paid' && !reference) throw new SettingsError('Add a payment reference, like "Zelle 1/25".')
    const n = await getPrisma().$executeRaw(Prisma.sql`
      UPDATE promoter_commissions SET status = ${to}, reference = COALESCE(${reference || null}, reference), paid_at = ${to === 'paid' ? new Date() : null}, updated_at = now()
      WHERE status = ${from} AND ${one ? Prisma.sql`id = ${one}` : Prisma.sql`promoter_id = ${str(f, 'promoterId')}`}`)
    await audit(v.email, `commission_${to}`, one || str(f, 'promoterId'), { from, count: n, reference })
    return n ? `${n} commission${n === 1 ? '' : 's'} marked ${to}.${to === 'paid' ? ' No money was sent: this only records it.' : ''}` : 'Nothing to update.'
  })
}

export async function financeAction(f: FormData) {
  return run(f, ['finance'], async (v) => {
    const s = await friday(f)
    const labels = f.getAll('expLabel').map((x) => String(x).trim().slice(0, 60))
    const amounts = f.getAll('expAmount').map((x) => String(x).replace(/[$,\s]/g, ''))
    const expenses = labels.flatMap((label, i) => {
      if (!label) return []
      if (!/^\d{1,8}(\.\d{1,2})?$/.test(amounts[i] || '0')) throw new SettingsError(`${label}: enter an amount like 75.`)
      return [{ label, cents: Math.round(Number(amounts[i] || '0') * 100) }]
    })
    const tiers = str(f, 'tiers').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const m = /^\$?([\d,]+)\s*=\s*(\d{1,3}(?:\.\d{1,2})?)\s*%?$/.exec(l)
      if (!m || Number(m[2]) > 100) throw new SettingsError(`Bar tier "${l}": write it like 5000 = 10.`)
      return { fromCents: Number(m[1].replace(/,/g, '')) * 100, bps: Math.round(Number(m[2]) * 100) }
    })
    const max = str(f, 'maxPct').replace('%', '')
    if (max && (!/^\d{1,3}(\.\d{1,2})?$/.test(max) || Number(max) > 100)) throw new SettingsError('Highest rate: enter a percent, or leave it blank.')
    const terms = parseBarTerms({ method: str(f, 'method'), tiers: tiers.length ? tiers : DEFAULT_BAR_TERMS.tiers, maxBps: max ? Math.round(Number(max) * 100) : null })
    const before = await loadFinance(s.id)
    const row = { sectionBottle: money(f, 'sectionBottle', 'Section bottle sales'), generalBar: money(f, 'generalBar', 'General bar sales'), sponsorship: money(f, 'sponsorship', 'Sponsorship') ?? 0, other: money(f, 'other', 'Other revenue') ?? 0 }
    await getPrisma().$executeRaw(Prisma.sql`
      INSERT INTO session_finance (session_id, section_bottle_cents, general_bar_cents, sponsorship_cents, other_revenue_cents, expenses, bar_terms, updated_by)
      VALUES (${s.id}, ${row.sectionBottle}, ${row.generalBar}, ${row.sponsorship}, ${row.other}, ${JSON.stringify(expenses)}::jsonb, ${JSON.stringify(terms)}::jsonb, ${v.email})
      ON CONFLICT (session_id) DO UPDATE SET section_bottle_cents = EXCLUDED.section_bottle_cents, general_bar_cents = EXCLUDED.general_bar_cents, sponsorship_cents = EXCLUDED.sponsorship_cents,
        other_revenue_cents = EXCLUDED.other_revenue_cents, expenses = EXCLUDED.expenses, bar_terms = EXCLUDED.bar_terms, updated_by = EXCLUDED.updated_by, updated_at = now()`)
    await audit(v.email, 'finance_saved', s.date, { before, after: { ...row, expenses, terms } })
    return 'Saved.'
  })
}

export async function syncAction(f: FormData) {
  return run(f, ['manage'], async (v) => {
    const id = str(f, 'id')
    const n = await getPrisma().$executeRaw(Prisma.sql`
      UPDATE marketing_sync_jobs SET status = 'pending', attempts = 0, next_attempt_at = now(), updated_at = now()
      WHERE ${id ? Prisma.sql`id = ${id} AND status IN ('failed','pending')` : Prisma.sql`status IN ('failed','pending')`}`)
    const r = await runSyncJobs(40)
    await audit(v.email, 'sync_retried', id || 'all', { queued: n, ...r })
    return `${r.done} synced, ${r.skipped} skipped, ${r.retry + r.failed} still failing.`
  })
}
