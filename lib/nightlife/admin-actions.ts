'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'
import { zonedLocalToUtc } from '@/lib/tickets/zoned-time'
import { cleanPromoterCode, REQUEST_STATUSES, type RequestStatus } from './rules'
import { saveSection, saveSettings, savePromoter, updateRequest } from './store'

async function requireAdmin(): Promise<string> {
  const admin = await verifySession((await cookies()).get(SESSION_COOKIE)?.value ?? '')
  if (!admin) throw new Error('Not signed in as admin')
  return admin.email
}

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const cents = (f: FormData, k: string) => {
  const n = Number(str(f, k).replace(/[$,]/g, ''))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0
}
const int = (f: FormData, k: string, min = 0) => {
  const n = Math.round(Number(str(f, k)))
  return Number.isFinite(n) && n >= min ? n : min
}

async function eventTz(eventId: string) {
  const e = await getPrisma().event.findUnique({ where: { id: eventId }, select: { id: true, venue: { select: { timezone: true } } } })
  if (!e) throw new Error('Event not found')
  return e.venue.timezone || 'America/Chicago'
}

export async function saveGuestlistSettingsAction(f: FormData) {
  await requireAdmin()
  const eventId = str(f, 'eventId')
  const tz = await eventTz(eventId)
  const cutoffLocal = str(f, 'cutoff')
  const cap = str(f, 'cap')
  await saveSettings(eventId, {
    guestlistOpen: f.get('open') != null,
    guestlistCutoffAt: cutoffLocal ? zonedLocalToUtc(cutoffLocal, tz) : null,
    guestlistCap: cap ? int(f, 'cap', 1) : null,
    guestlistNote: str(f, 'note') || null,
  })
  revalidatePath('/admin/nightlife')
  revalidatePath('/fiftyhospitality/guestlist')
}

export async function saveSectionAction(f: FormData) {
  await requireAdmin()
  const eventId = str(f, 'eventId')
  await eventTz(eventId)
  const name = str(f, 'name')
  if (!name) throw new Error('Name the section')
  await saveSection({
    id: str(f, 'id') || null, eventId, name, capacity: int(f, 'capacity', 1), quantity: int(f, 'quantity', 0),
    reservationFeeCents: cents(f, 'fee'), bottleMinimumCents: cents(f, 'bottleMin'), includedAdmissions: int(f, 'admissions', 0),
    conditions: str(f, 'conditions') || null, mapUrl: /^https:\/\//.test(str(f, 'mapUrl')) ? str(f, 'mapUrl') : null,
    birthdayFeeWaived: f.get('birthdayWaived') != null, active: f.get('active') != null, sortOrder: int(f, 'sortOrder', 0),
  })
  revalidatePath('/admin/nightlife')
  revalidatePath('/fiftyhospitality/vip')
}

export async function updateRequestAction(f: FormData) {
  await requireAdmin()
  const status = str(f, 'status') as RequestStatus
  if (!(REQUEST_STATUSES as readonly string[]).includes(status)) throw new Error('Bad status')
  await updateRequest(str(f, 'id'), status, str(f, 'note').slice(0, 500) || null)
  revalidatePath('/admin/nightlife')
}

export async function savePromoterAction(f: FormData) {
  await requireAdmin()
  const code = cleanPromoterCode(str(f, 'code'))
  const name = str(f, 'name')
  if (!code || !name) throw new Error('A promoter needs a name and a link code')
  const pct = Number(str(f, 'commissionPct'))
  await savePromoter({
    id: str(f, 'id') || null, code, name, email: str(f, 'email') || null, phone: str(f, 'phone') || null,
    sectionCommissionBps: Number.isFinite(pct) ? Math.min(10_000, Math.max(0, Math.round(pct * 100))) : 0,
    guestBountyCents: cents(f, 'bounty'), active: f.get('active') != null,
  })
  revalidatePath('/admin/nightlife')
}
