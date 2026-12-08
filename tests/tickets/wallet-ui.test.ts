import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { CARD_PAYMENT_OPTIONS, MORE_PAYMENT_METHODS, WALLET_PAYER_REQUEST, checkoutPaymentMenu, expressCheckoutOptions, keepWalletRequest, uaFamily, walletCheckingLabel } from '../../lib/tickets/wallet-ui'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'

test('only the card row is visible, and Cash App sits behind More', () => {
  assert.equal(CARD_PAYMENT_OPTIONS.layout.type, 'accordion')
  assert.equal(CARD_PAYMENT_OPTIONS.layout.visibleAccordionItemsCount, 1)
  assert.equal(CARD_PAYMENT_OPTIONS.paymentMethodOrder[0], 'card')
  assert.ok(CARD_PAYMENT_OPTIONS.paymentMethodOrder.indexOf('cashapp') > 0)
  assert.ok(CARD_PAYMENT_OPTIONS.paymentMethodOrder.includes('klarna'))
  assert.ok(CARD_PAYMENT_OPTIONS.paymentMethodOrder.includes('afterpay_clearpay'))
  assert.ok(CARD_PAYMENT_OPTIONS.paymentMethodOrder.includes('amazon_pay'))
  assert.equal(CARD_PAYMENT_OPTIONS.wallets.link, 'never')
  assert.equal(CARD_PAYMENT_OPTIONS.wallets.applePay, 'never')
  assert.equal(CARD_PAYMENT_OPTIONS.wallets.googlePay, 'never')
})

test('google pay is inside more, not the visible card row', () => {
  assert.equal(MORE_PAYMENT_METHODS[0].id, 'google_pay')
  assert.equal(MORE_PAYMENT_METHODS[0].label, 'Google Pay')
  assert.ok(MORE_PAYMENT_METHODS.some((item) => item.id === 'cashapp'))
  assert.ok(CARD_PAYMENT_OPTIONS.paymentMethodOrder.indexOf('google_pay') > 0)
  assert.ok(CARD_PAYMENT_OPTIONS.paymentMethodOrder.indexOf('google_pay') < CARD_PAYMENT_OPTIONS.paymentMethodOrder.indexOf('cashapp'))
})

test('desktop Google Pay stays inside More, and only Apple Pay can be the default wallet', () => {
  const desktop = checkoutPaymentMenu(false)
  assert.equal(desktop.choice, 'card')
  assert.equal(desktop.wallet, null)
  assert.deepEqual(desktop.top.map((item) => item.id), ['card', 'more'])
  assert.equal(desktop.top.some((item) => item.label === 'Google Pay'), false)
  assert.deepEqual(desktop.more.map((item) => item.id).slice(0, 4), ['google_pay', 'cashapp', 'klarna', 'afterpay_clearpay'])

  const apple = checkoutPaymentMenu(true)
  assert.equal(apple.choice, 'wallet')
  assert.equal(apple.wallet, 'apple_pay')
  assert.equal(apple.top[0].id, 'apple_pay')
  assert.equal(apple.top.some((item) => item.label === 'Google Pay'), false)
  assert.equal(apple.more[0].id, 'google_pay')

  assert.equal(keepWalletRequest({ applePay: false, googlePay: true }), true)
  assert.equal(keepWalletRequest({ applePay: true, googlePay: false }), true)
  assert.equal(keepWalletRequest({ applePay: false, googlePay: false }), false)

  const checkout = readFileSync(new URL('../../components/event/EmbeddedCheckout.tsx', import.meta.url), 'utf8')
  assert.match(checkout, /checkoutPaymentMenu/)
  assert.match(checkout, /paymentAttemptKind\(choice, moreId\)/)
  assert.equal(checkout.includes('const MORE_METHODS'), false)
  assert.equal(checkout.includes("setWallet(applePay ? 'apple_pay' : 'google_pay')"), false)
  assert.equal(checkout.includes("wallet === 'google_pay' ? 'Google Pay'"), false)
})

test('iPhone shows Apple Pay, Android shows Google Pay, and Link is off', () => {
  const iphone = expressCheckoutOptions(IPHONE)
  const android = expressCheckoutOptions(ANDROID)
  assert.equal(iphone.paymentMethods.applePay, 'always')
  assert.equal(iphone.paymentMethods.googlePay, 'never')
  assert.equal(iphone.paymentMethods.link, 'never')
  assert.deepEqual(iphone.paymentMethodOrder, ['apple_pay'])
  assert.equal(android.paymentMethods.googlePay, 'always')
  assert.equal(android.paymentMethods.applePay, 'never')
  assert.equal(android.paymentMethods.link, 'never')
  assert.equal(iphone.layout.maxColumns, 1)
  assert.equal(iphone.layout.maxRows, 1)
  assert.equal(iphone.layout.overflow, 'auto')
  assert.equal('billingAddressRequired' in iphone, false)
  assert.equal('shippingAddressRequired' in iphone, false)
  assert.equal('billingAddressRequired' in android, false)
  assert.equal('shippingAddressRequired' in android, false)
  assert.equal(iphone.emailRequired, false)
  assert.equal(iphone.phoneNumberRequired, false)
  assert.equal(android.emailRequired, false)
  assert.equal(android.phoneNumberRequired, false)
  assert.equal(WALLET_PAYER_REQUEST.requestPayerName, false)
  assert.equal(WALLET_PAYER_REQUEST.requestPayerEmail, false)
  assert.equal(WALLET_PAYER_REQUEST.requestPayerPhone, false)
  assert.equal('requestShipping' in WALLET_PAYER_REQUEST, false)
})

test('the payment row names what it is checking, and is never blank', () => {
  assert.equal(walletCheckingLabel(IPHONE), 'Checking Apple Pay…')
  assert.equal(walletCheckingLabel(ANDROID), 'Checking Google Pay…')
  assert.equal(walletCheckingLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'), 'Checking payment…')
  assert.ok(walletCheckingLabel('').length > 0)
})

test('wallet logs use a coarse browser family', () => {
  assert.equal(uaFamily(IPHONE), 'ios-safari')
  assert.equal(uaFamily(ANDROID), 'android-chrome')
  assert.equal(uaFamily('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'), 'chrome')
})
