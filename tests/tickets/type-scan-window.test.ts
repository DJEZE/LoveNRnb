import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  checkTypeScanWindow, customerValidLabel, customerValidNote, parseTypeScanRule, type TypeScanRule,
} from '../../lib/tickets/type-scan-window'
import { typeWindowGate } from '../../lib/tickets/entry-gate'

const CT = 'America/Chicago'
// Feb 12, 2027, 10:30 PM Central = Feb 13 04:30 UTC
const rule = (over: Partial<TypeScanRule> = {}): TypeScanRule => ({
  restricted: true, opensAt: null, cutoffAt: new Date('2027-02-13T04:30:00Z'), overrideAllowed: false, message: null, ...over,
})

test('the whole cutoff minute is valid: 10:30:59 PM accepted, 10:31:00 PM rejected', () => {
  assert.equal(checkTypeScanWindow(rule(), new Date('2027-02-13T04:30:00Z'), CT).ok, true)
  assert.equal(checkTypeScanWindow(rule(), new Date('2027-02-13T04:30:59.999Z'), CT).ok, true)
  const late = checkTypeScanWindow(rule(), new Date('2027-02-13T04:31:00Z'), CT)
  assert.equal(late.ok, false)
  if (!late.ok) {
    assert.equal(late.reason, 'entry_expired')
    assert.equal(late.message, 'ENTRY WINDOW EXPIRED — This ticket was only valid until 10:30 PM.')
  }
  // a cutoff saved with stray seconds still means the whole 10:30 minute
  assert.equal(checkTypeScanWindow(rule({ cutoffAt: new Date('2027-02-13T04:30:42Z') }), new Date('2027-02-13T04:30:59Z'), CT).ok, true)
})

test('scan start: not yet open before it, open from its first second', () => {
  const r = rule({ opensAt: new Date('2027-02-13T03:00:00Z') }) // 9:00 PM CT
  const early = checkTypeScanWindow(r, new Date('2027-02-13T02:59:59Z'), CT)
  assert.equal(early.ok, false)
  if (!early.ok) assert.equal(early.reason, 'entry_not_open')
  assert.equal(checkTypeScanWindow(r, new Date('2027-02-13T03:00:00Z'), CT).ok, true)
})

test('unrestricted and turned-off ticket types follow the normal rules', () => {
  assert.equal(checkTypeScanWindow(null, new Date('2030-01-01T00:00:00Z'), CT).ok, true)
  assert.equal(checkTypeScanWindow(rule({ restricted: false }), new Date('2030-01-01T00:00:00Z'), CT).ok, true)
  assert.equal(customerValidLabel(null, CT), '')
})

test('venue time zone and daylight saving: same rule reads in the venue time, after the DST change too', () => {
  assert.equal(customerValidLabel(rule(), CT), 'Valid until 10:30 PM')
  assert.equal(customerValidLabel(rule(), 'America/New_York'), 'Valid until 11:30 PM')
  // Mar 20, 2027 (after DST starts Mar 14): 10:30 PM CDT = 03:30 UTC next day
  const dst = rule({ cutoffAt: new Date('2027-03-21T03:30:00Z') })
  assert.equal(customerValidLabel(dst, CT), 'Valid until 10:30 PM')
  assert.match(customerValidNote(rule(), CT), /must arrive and have your ticket scanned by 10:30 PM/)
})

test('nights that run past midnight: a 1:00 AM cutoff', () => {
  const r = rule({ opensAt: new Date('2027-02-13T03:00:00Z'), cutoffAt: new Date('2027-02-13T07:00:00Z') }) // 9 PM - 1 AM CT
  assert.equal(checkTypeScanWindow(r, new Date('2027-02-13T06:30:00Z'), CT).ok, true) // 12:30 AM
  assert.equal(checkTypeScanWindow(r, new Date('2027-02-13T07:00:59Z'), CT).ok, true) // 1:00:59 AM
  assert.equal(checkTypeScanWindow(r, new Date('2027-02-13T07:01:00Z'), CT).ok, false)
  assert.equal(customerValidLabel(r, CT), 'Valid 9:00 PM – 1:00 AM')
})

test('custom expiration message replaces the default', () => {
  const out = checkTypeScanWindow(rule({ message: 'Comp list closed. See the box office.' }), new Date('2027-02-13T05:00:00Z'), CT)
  assert.equal(!out.ok && out.message, 'Comp list closed. See the box office.')
})

test('admin settings are validated', () => {
  assert.equal(parseTypeScanRule({ enabled: true }).ok, false, 'cutoff required when on')
  assert.equal(parseTypeScanRule({ enabled: true, opensAt: '2027-02-13T05:00:00Z', cutoffAt: '2027-02-13T04:00:00Z' }).ok, false)
  const ok = parseTypeScanRule({ enabled: true, cutoffAt: '2027-02-13T04:30:00Z', overrideAllowed: true, message: ' x ' })
  assert.ok(ok.ok && ok.rule.overrideAllowed && ok.rule.message === 'x')
  assert.deepEqual(parseTypeScanRule({ enabled: false }), { ok: true, rule: { restricted: false, opensAt: null, cutoffAt: null, overrideAllowed: false, message: null } })
})

function fakeDb(r: TypeScanRule | null) {
  const writes: string[] = []
  ;(globalThis as unknown as { ticketPrisma: unknown }).ticketPrisma = {
    ticket: { findUnique: async () => ({ id: 't1', eventId: 'e1', ticketTypeId: 'tt1', ticketType: { name: 'Ladies Free RSVP' }, event: { venue: { timezone: CT } } }) },
    $queryRaw: async () => (r ? [{ id: 'tt1', scan_restricted: r.restricted, scan_opens_at: r.opensAt, scan_cutoff_at: r.cutoffAt, scan_override_allowed: r.overrideAllowed, scan_expired_message: r.message }] : []),
    $executeRaw: async (q: { strings?: string[] }) => { writes.push((q.strings ?? []).join('?')); return 1 },
  }
  return writes
}
const late = new Date('2027-02-13T04:45:00Z')

test('expired scan is rejected on the server, logged as an attempt, and never checks the ticket in', async () => {
  const writes = fakeDb(rule())
  const out = await typeWindowGate({ ticketId: 't1', scannedBy: 'door@x.com', isAdmin: false, now: late })
  assert.equal(out.ok, false)
  if (!out.ok) {
    assert.equal(out.reason, 'entry_expired')
    assert.equal(out.ticketType, 'Ladies Free RSVP')
    assert.equal(out.window, 'until 10:30 PM')
    assert.equal(out.scanTime, '10:45 PM')
    assert.equal(out.canOverride, false)
  }
  assert.equal(writes.length, 1)
  assert.match(writes[0], /ticket_scan_attempts/)
})

test('override: only an admin, only if the ticket type allows it, only with a reason, and it is logged', async () => {
  fakeDb(rule({ overrideAllowed: false }))
  assert.equal((await typeWindowGate({ ticketId: 't1', scannedBy: 'a@x.com', isAdmin: true, override: true, reason: 'VIP', now: late })).ok, false, 'type does not allow override')
  fakeDb(rule({ overrideAllowed: true }))
  assert.equal((await typeWindowGate({ ticketId: 't1', scannedBy: 's@x.com', isAdmin: false, override: true, reason: 'VIP', now: late })).ok, false, 'door staff cannot override')
  const noReason = await typeWindowGate({ ticketId: 't1', scannedBy: 'a@x.com', isAdmin: true, override: true, reason: ' ', now: late })
  assert.equal(!noReason.ok && noReason.reason, 'override_reason_required')
  const writes = fakeDb(rule({ overrideAllowed: true }))
  const ok = await typeWindowGate({ ticketId: 't1', scannedBy: 'a@x.com', isAdmin: true, override: true, reason: 'Promoter guest', now: late })
  assert.equal(ok.ok, true)
  if (ok.ok) await ok.afterCheckIn()
  assert.equal(writes.length, 1)
  assert.match(writes[0], /ticket_scan_overrides/)
})

test('unrestricted ticket types pass the gate with nothing logged', async () => {
  const writes = fakeDb(null)
  const out = await typeWindowGate({ ticketId: 't1', scannedBy: 's@x.com', isAdmin: false, now: late })
  assert.equal(out.ok, true)
  assert.equal(writes.length, 0)
})
