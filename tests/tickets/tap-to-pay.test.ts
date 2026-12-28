import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ASK_ADMIN_MESSAGE, UPDATE_IOS_MESSAGE, asTapToPayError, awarenessDismissedKey, classifyTapToPayError, iosTooOld,
  parseUnshownResult, progressPercent, unshownResultNotice,
} from '../../mobile/src/lib/tap-to-pay-errors'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'

test('iOS below 16.4 is told to update; unknown versions are left to Apple', () => {
  assert.equal(iosTooOld('15.8'), true)
  assert.equal(iosTooOld('16.3.1'), true)
  assert.equal(iosTooOld('16.4'), false)
  assert.equal(iosTooOld('17.0'), false)
  assert.equal(iosTooOld(18), false)
  assert.equal(iosTooOld(undefined), false)
})

test('terms error: door staff are told to ask an admin, admins are told to accept', () => {
  assert.equal(classifyTapToPayError('Terms of service have not been accepted', 'door_staff').message, ASK_ADMIN_MESSAGE)
  assert.equal(classifyTapToPayError('The terms of service must be accepted', 'admin').kind, 'terms')
  assert.notEqual(classifyTapToPayError('terms', 'admin').message, ASK_ADMIN_MESSAGE)
  assert.equal(classifyTapToPayError('Unsupported OS version', 'admin').message, UPDATE_IOS_MESSAGE)
  assert.deepEqual(classifyTapToPayError('Card declined', 'door_staff'), { kind: 'other', message: 'Card declined' })
  assert.equal(classifyTapToPayError('', 'admin').kind, 'other')
})

test('terms error by Stripe code, even when the text never says "terms"', () => {
  const notAccepted = { code: 'READER_SOFTWARE_UPDATE_FAILED', message: 'The merchant must finish onboarding.' }
  assert.deepEqual(classifyTapToPayError(notAccepted, 'door_staff'), { kind: 'terms', message: ASK_ADMIN_MESSAGE })
  const admin = classifyTapToPayError(notAccepted, 'admin')
  assert.equal(admin.kind, 'terms')
  assert.match(admin.message, /^Accept Apple's/)
  // Code with no message at all, and Apple's own error name under any code.
  assert.equal(classifyTapToPayError({ code: 'READER_SOFTWARE_UPDATE_FAILED' }, 'door_staff').message, ASK_ADMIN_MESSAGE)
  const byName = { code: 'UNEXPECTED_SDK_ERROR', message: 'Failed', metadata: { tapToPayReaderErrorName: 'accountNotLinked' } }
  assert.equal(classifyTapToPayError(byName, 'door_staff').message, ASK_ADMIN_MESSAGE)
  // A thrown Stripe error keeps its code on the way to the classifier.
  assert.equal(classifyTapToPayError(asTapToPayError(Object.assign(new Error('Failed'), notAccepted)), 'door_staff').message, ASK_ADMIN_MESSAGE)
})

test('other failures are not blamed on the terms', () => {
  const code = 'READER_SOFTWARE_UPDATE_FAILED'
  assert.equal(classifyTapToPayError({ code, message: 'Could not prepare the reader.' }, 'door_staff').kind, 'other')
  assert.equal(classifyTapToPayError({ code, message: 'Failed', metadata: { prepareFailedReason: 'x' } }, 'door_staff').kind, 'other')
  assert.equal(classifyTapToPayError({ code, message: 'Unsupported OS version: prepare failed' }, 'admin').message, UPDATE_IOS_MESSAGE)
  assert.deepEqual(classifyTapToPayError({ code: 'DECLINED_BY_STRIPE_API', message: 'Card declined' }, 'door_staff'), { kind: 'other', message: 'Card declined' })
  assert.equal(classifyTapToPayError({ code: 'CANCELED', message: 'The payment was canceled.' }, 'admin').kind, 'other')
})

test('unseen results: a failure says so, an unknown result never claims there was no charge', () => {
  const failed = parseUnshownResult(JSON.stringify({ status: 'failed', amount: '$23.49', eventName: 'LoveNRnB', reason: 'Card declined' }))
  assert.ok(failed)
  assert.deepEqual(unshownResultNotice(failed), { title: 'Payment not completed', body: '$23.49 · LoveNRnB\nCard declined' })
  const pending = unshownResultNotice({ status: 'pending', amount: '$23.49', eventName: '', reason: '' })
  assert.equal(pending.title, 'Payment not confirmed')
  assert.match(pending.body, /before charging again/)
  assert.equal(parseUnshownResult(null), null)
  assert.equal(parseUnshownResult('not json'), null)
  assert.equal(parseUnshownResult('{"status":"paid"}'), null)
})

test('progress shows whole percents and awareness is remembered per user', () => {
  assert.equal(progressPercent(0.426), 43)
  assert.equal(progressPercent(null), 0)
  assert.equal(progressPercent(2), 100)
  assert.notEqual(awarenessDismissedKey('user_a'), awarenessDismissedKey('user_b'))
})

test('prices unchanged: $20 GA = 2349', () => {
  assert.equal(buyerFeeQuote(2000, 1).totalCents, 2349)
})
