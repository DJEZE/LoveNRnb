import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDoorReceiptEmail, cardLine, sendDoorReceipt } from '../../lib/tickets/door-receipt'

const intent = (over: Partial<{ status: string; staff: string; source: string }> = {}) => async () => ({
  id: 'pi_1', status: over.status ?? 'succeeded', amount: 2349, brand: 'visa', last4: '4242',
  metadata: { source: over.source ?? 'door', staff_email: over.staff ?? 'staff@x.com', event_id: 'e1' },
})
const base = { paymentIntentId: 'pi_1', email: 'Guest@Example.com', status: 'approved', staffEmail: 'staff@x.com', isAdmin: false }

test('approved receipt: amount, card and event come from Stripe and our database, not the app', async () => {
  const sent: { to: string; subject: string; html: string; text: string }[] = []
  const res = await sendDoorReceipt(base, {
    loadIntent: intent(), eventName: async () => 'The Valentine\'s Experience', sender: async (m) => { sent.push(m); return {} }, now: new Date('2027-02-13T03:00:00Z'),
  })
  assert.deepEqual(res, { ok: true })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'guest@example.com')
  assert.match(sent[0].subject, /\$23\.49/)
  assert.match(sent[0].text, /Visa ending in 4242/)
  assert.match(sent[0].html, /Valentine&#39;s|Valentine's/)
})

test('declined receipt says no charge was made', () => {
  const m = buildDoorReceiptEmail({ status: 'declined', eventName: 'Night', amountCents: 2349, brand: null, last4: null, when: new Date('2027-02-13T03:00:00Z') })
  assert.match(m.text, /not charged/)
  assert.doesNotMatch(m.text, /Card:/)
})

test('receipts are refused for the wrong status, a non-door payment, another staff member, or a bad email', async () => {
  const sender = async () => ({})
  assert.equal((await sendDoorReceipt({ ...base, status: 'declined' }, { loadIntent: intent(), sender }) as { status: number }).status, 409)
  assert.equal((await sendDoorReceipt(base, { loadIntent: intent({ status: 'requires_payment_method' }), sender }) as { status: number }).status, 409)
  assert.equal((await sendDoorReceipt(base, { loadIntent: intent({ source: 'web' }), sender }) as { status: number }).status, 404)
  assert.equal((await sendDoorReceipt(base, { loadIntent: intent({ staff: 'other@x.com' }), sender }) as { status: number }).status, 403)
  assert.equal((await sendDoorReceipt({ ...base, isAdmin: true }, { loadIntent: intent({ staff: 'other@x.com' }), sender, eventName: async () => 'x' })).ok, true)
  assert.equal((await sendDoorReceipt({ ...base, email: 'nope' }, { loadIntent: intent(), sender }) as { status: number }).status, 400)
  assert.equal((await sendDoorReceipt({ ...base, paymentIntentId: '../x' }, { loadIntent: intent(), sender }) as { status: number }).status, 400)
})

test('card line only shows four digits', () => {
  assert.equal(cardLine('mastercard', '1234'), 'Mastercard ending in 1234')
  assert.equal(cardLine('visa', '4242424242424242'), null)
  assert.equal(cardLine(null, null), null)
})
