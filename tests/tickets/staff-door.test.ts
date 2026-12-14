import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { priceLines } from '../../lib/tickets/order-pricing'
import { roleFromAdminUser } from '../../lib/staff/role'
import { doorPlaceholderEmail, isDoorPlaceholderEmail } from '../../lib/staff/door-email'
import { consumeHandoffToken, createHandoffToken, HANDOFF_TTL_MS } from '../../lib/staff/handoff'
import { afterDoorFulfillment, sha256Hex } from '../../lib/staff/door'

type Row = { id: string; tokenHash: string; adminUserId: string; expiresAt: Date; usedAt: Date | null }

function fakePrisma() {
  const rows: Row[] = []
  const tickets = [
    { id: 't1', orderId: 'o1', status: 'issued' },
    { id: 't2', orderId: 'o1', status: 'issued' },
    { id: 't3', orderId: 'other', status: 'issued' },
  ]
  const sales = new Set<string>()
  const fake = {
    adminHandoffToken: {
      create: async ({ data }: { data: Omit<Row, 'id' | 'usedAt'> }) => { rows.push({ id: String(rows.length), usedAt: null, ...data }) },
      deleteMany: async () => ({ count: 0 }),
      updateMany: async ({ where, data }: { where: { tokenHash: string; usedAt: null; expiresAt: { gt: Date } }; data: { usedAt: Date } }) => {
        const row = rows.find((r) => r.tokenHash === where.tokenHash && r.usedAt === null && r.expiresAt > where.expiresAt.gt)
        if (!row) return { count: 0 }
        row.usedAt = data.usedAt
        return { count: 1 }
      },
      findUnique: async ({ where }: { where: { tokenHash: string } }) => rows.find((r) => r.tokenHash === where.tokenHash) ?? null,
    },
    ticket: {
      updateMany: async ({ where }: { where: { orderId: string; status: string } }) => {
        let count = 0
        for (const t of tickets) if (t.orderId === where.orderId && t.status === where.status) { t.status = 'checked_in'; count++ }
        return { count }
      },
    },
    // door_sales insert: the SQL uses ON CONFLICT DO NOTHING, so the set models that.
    $executeRaw: async (query: { values: unknown[] }) => { sales.add(String(query.values[0])) ; return 1 },
  }
  ;(globalThis as unknown as { ticketPrisma: unknown }).ticketPrisma = fake
  return { rows, tickets, sales }
}

test('role: admin, door_staff, fan', () => {
  assert.equal(roleFromAdminUser({ role: 'admin', isActive: true }), 'admin')
  assert.equal(roleFromAdminUser({ role: 'owner', isActive: true }), 'admin')
  assert.equal(roleFromAdminUser({ role: 'door_staff', isActive: true }), 'door_staff')
  assert.equal(roleFromAdminUser({ role: 'admin', isActive: false }), 'fan')
  assert.equal(roleFromAdminUser(null), 'fan')
})

test('placeholder door email is recognised and stable', () => {
  const a = doorPlaceholderEmail('key-1')
  assert.equal(a, doorPlaceholderEmail('key-1'))
  assert.notEqual(a, doorPlaceholderEmail('key-2'))
  assert.ok(isDoorPlaceholderEmail(a))
  assert.ok(!isDoorPlaceholderEmail('fan@gmail.com'))
})

test('handoff token works once', async () => {
  fakePrisma()
  const token = await createHandoffToken('admin-1')
  assert.equal(await consumeHandoffToken(token), 'admin-1')
  assert.equal(await consumeHandoffToken(token), null, 'second use is refused')
  assert.equal(await consumeHandoffToken('not-a-real-token-at-all-123456'), null)
})

test('handoff token expires after 60 seconds', async () => {
  fakePrisma()
  assert.equal(HANDOFF_TTL_MS, 60_000)
  const now = new Date('2027-01-01T00:00:00Z')
  const token = await createHandoffToken('admin-1', now)
  assert.equal(await consumeHandoffToken(token, new Date(now.getTime() + 61_000)), null)
  const fresh = await createHandoffToken('admin-1', now)
  assert.equal(await consumeHandoffToken(fresh, new Date(now.getTime() + 59_000)), 'admin-1')
})

test('door fulfillment hook is idempotent: one check-in per ticket, one sale row', async () => {
  const { tickets, sales } = fakePrisma()
  await afterDoorFulfillment({ orderId: 'o1', staffEmail: 'staff@x.com' })
  await afterDoorFulfillment({ orderId: 'o1', staffEmail: 'staff@x.com' })
  assert.deepEqual(tickets.map((t) => t.status), ['checked_in', 'checked_in', 'issued'])
  assert.equal(sales.size, 1)
})

test('prices are unchanged: $20 GA = 2349, $10 early bird = 1319, door uses the same pricing', () => {
  assert.equal(buyerFeeQuote(2000, 1).totalCents, 2349)
  assert.equal(buyerFeeQuote(1000, 1).totalCents, 1319)
  const door = priceLines([{ unitPriceCents: 2000, quantity: 1, feeUnits: 1 }], null)
  assert.equal(door.totalCents, 2349)
})

test('qr hash is sha256 hex', () => {
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
})
