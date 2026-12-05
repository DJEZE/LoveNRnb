import assert from 'node:assert/strict'
import test from 'node:test'
import { CARD_PAYMENT_OPTIONS, EXPRESS_CHECKOUT_OPTIONS, uaFamily } from '../../lib/tickets/wallet-ui'

test('card and cash app stay visible and google pay sits inside more', () => {
  assert.deepEqual(CARD_PAYMENT_OPTIONS.paymentMethodOrder.slice(0, 2), ['card', 'cashapp'])
  assert.equal(CARD_PAYMENT_OPTIONS.paymentMethodOrder[2], 'google_pay')
  assert.equal(CARD_PAYMENT_OPTIONS.layout.type, 'accordion')
  assert.equal(CARD_PAYMENT_OPTIONS.layout.visibleAccordionItemsCount, 2)
  assert.ok(CARD_PAYMENT_OPTIONS.paymentMethodOrder.length > 2)
  assert.equal(CARD_PAYMENT_OPTIONS.wallets.googlePay, 'auto')
  assert.equal(CARD_PAYMENT_OPTIONS.wallets.applePay, 'never')
  assert.equal(CARD_PAYMENT_OPTIONS.wallets.link, 'never')
  assert.equal(CARD_PAYMENT_OPTIONS.walletOptions.emailRequired, true)
  assert.equal(CARD_PAYMENT_OPTIONS.walletOptions.phoneNumberRequired, true)
})

test('apple pay is the only express button and link stays off', () => {
  assert.equal(EXPRESS_CHECKOUT_OPTIONS.layout.maxColumns, 1)
  assert.equal(EXPRESS_CHECKOUT_OPTIONS.layout.maxRows, 1)
  assert.equal(EXPRESS_CHECKOUT_OPTIONS.layout.overflow, 'auto')
  assert.equal(EXPRESS_CHECKOUT_OPTIONS.paymentMethods.applePay, 'always')
  assert.equal(EXPRESS_CHECKOUT_OPTIONS.paymentMethods.googlePay, 'never')
  assert.equal(EXPRESS_CHECKOUT_OPTIONS.paymentMethods.link, 'never')
  assert.deepEqual(EXPRESS_CHECKOUT_OPTIONS.paymentMethodOrder, ['apple_pay'])
  assert.equal('billingAddressRequired' in EXPRESS_CHECKOUT_OPTIONS, false)
  assert.equal(EXPRESS_CHECKOUT_OPTIONS.emailRequired, true)
  assert.equal(EXPRESS_CHECKOUT_OPTIONS.phoneNumberRequired, true)
})

test('wallet logs use a coarse browser family', () => {
  assert.equal(uaFamily('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'), 'ios-safari')
  assert.equal(uaFamily('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'), 'android-chrome')
  assert.equal(uaFamily('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'), 'chrome')
})
