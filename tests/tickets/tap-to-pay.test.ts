import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ASK_ADMIN_MESSAGE, UPDATE_IOS_MESSAGE, awarenessDismissedKey, classifyTapToPayError, iosTooOld, progressPercent,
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

test('progress shows whole percents and awareness is remembered per user', () => {
  assert.equal(progressPercent(0.426), 43)
  assert.equal(progressPercent(null), 0)
  assert.equal(progressPercent(2), 100)
  assert.notEqual(awarenessDismissedKey('user_a'), awarenessDismissedKey('user_b'))
})

test('prices unchanged: $20 GA = 2349', () => {
  assert.equal(buyerFeeQuote(2000, 1).totalCents, 2349)
})
