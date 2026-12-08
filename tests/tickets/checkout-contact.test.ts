import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buyerForOrder,
  buyerForPayment,
  checkoutBuyerMetadata,
  GENDER_REQUIRED_ERROR,
  requireCheckoutGender,
} from '../../lib/tickets/buyer'
import { readPaymentBilling } from '../../lib/tickets/stripe-events'
import {
  CHECKOUT_SECTION_ORDER,
  checkoutBillingDetails,
  paymentAttemptKind,
  paymentContactGate,
  REDIRECT_PAYMENT_METHOD_IDS,
} from '../../lib/tickets/checkout-fields'
import { blockedEmailTldMessage } from '../../lib/tickets/email-typo'
import { expressCheckoutOptions, WALLET_PAYER_REQUEST } from '../../lib/tickets/wallet-ui'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const empty = { firstName: '', lastName: '', email: '', phone: '' }

test('gender stays closed until Female, Male, or Prefer not to say is picked', () => {
  assert.equal(requireCheckoutGender('').ok, false)
  assert.equal(requireCheckoutGender(null).ok, false)
  assert.equal(requireCheckoutGender('NON_BINARY').ok, false)
  assert.equal(requireCheckoutGender('other').ok, false)
  for (const gender of ['FEMALE', 'MALE', 'PREFER_NOT_TO_SAY', 'female', ' male ']) {
    assert.equal(requireCheckoutGender(gender).ok, true)
  }
  const missing = requireCheckoutGender('')
  assert.equal(missing.ok, false)
  if (!missing.ok) assert.equal(missing.error, GENDER_REQUIRED_ERROR)
  const prefer = requireCheckoutGender('PREFER_NOT_TO_SAY')
  assert.equal(prefer.ok, true)
  if (prefer.ok) assert.equal(prefer.gender, 'PREFER_NOT_TO_SAY')
})

test('wallet billing details override empty manual name, email, and phone', () => {
  const buyer = buyerForPayment({ ...empty, gender: 'FEMALE' }, {
    name: '  Ada Lovelace ',
    email: 'Ada@Wallet.test',
    phone: ' +1 555-0100 ',
  })
  assert.equal(buyer.ok, true)
  if (!buyer.ok) return
  assert.equal(buyer.buyer.firstName, 'Ada')
  assert.equal(buyer.buyer.lastName, 'Lovelace')
  assert.equal(buyer.buyer.email, 'ada@wallet.test')
  assert.equal(buyer.buyer.phone, '+1 555-0100')
  assert.equal(buyer.buyer.gender, 'FEMALE')

  const metadata = checkoutBuyerMetadata(buyer.buyer)
  assert.equal(metadata.buyer_first_name, 'Ada')
  assert.equal(metadata.buyer_last_name, 'Lovelace')
  assert.equal(metadata.buyer_phone, '+1 555-0100')
  assert.equal(metadata.buyer_gender, 'FEMALE')
  const stored = buyerForOrder({
    email: buyer.buyer.email,
    holdName: buyer.buyer.name,
    holdPhone: buyer.buyer.phone,
    metadata,
  })
  assert.equal(stored.buyerFirstName, 'Ada')
  assert.equal(stored.buyerLastName, 'Lovelace')
  assert.equal(stored.buyerPhone, '+1 555-0100')
  assert.equal(stored.buyerGender, 'FEMALE')
  assert.equal(stored.email, 'ada@wallet.test')
})

test('typed fields win, and a wallet still fills blanks without a gender skip', () => {
  const kept = buyerForPayment({
    firstName: 'Manual',
    lastName: 'Person',
    email: 'manual@example.com',
    phone: '111',
    gender: 'MALE',
  }, {
    name: 'Grace Hopper',
    email: 'grace@apple.test',
    phone: '555-0199',
  })
  assert.equal(kept.ok, true)
  if (!kept.ok) return
  assert.equal(kept.buyer.firstName, 'Manual')
  assert.equal(kept.buyer.lastName, 'Person')
  assert.equal(kept.buyer.email, 'manual@example.com')
  assert.equal(kept.buyer.phone, '111')
  assert.equal(kept.buyer.gender, 'MALE')

  const blocked = buyerForPayment({ ...empty, gender: '' }, {
    name: 'Grace Hopper',
    email: 'grace@apple.test',
    phone: '555-0199',
  })
  assert.equal(blocked.ok, false)
  if (!blocked.ok) assert.equal(blocked.error, GENDER_REQUIRED_ERROR)

  const card = buyerForPayment({ ...empty, gender: 'FEMALE' })
  assert.equal(card.ok, false)
  if (!card.ok) assert.match(card.error, /first name/)
})

test('a missing wallet name, email, or phone falls back to the form, and both missing blocks payment', () => {
  const form = buyerForPayment({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '7135550100',
    gender: 'FEMALE',
  }, { name: '', email: '', phone: '' })
  assert.equal(form.ok, true)
  if (!form.ok) return
  assert.equal(form.buyer.firstName, 'Ada')
  assert.equal(form.buyer.lastName, 'Lovelace')
  assert.equal(form.buyer.email, 'ada@example.com')
  assert.equal(form.buyer.phone, '7135550100')

  const wallet = buyerForPayment({ ...empty, gender: 'MALE' }, {
    name: 'Grace Hopper',
    email: 'grace@wallet.test',
    phone: '+1 713-555-0199',
  })
  assert.equal(wallet.ok, true)
  if (!wallet.ok) return
  assert.equal(wallet.buyer.name, 'Grace Hopper')
  assert.equal(wallet.buyer.email, 'grace@wallet.test')
  assert.equal(wallet.buyer.phone, '+1 713-555-0199')

  const noName = buyerForPayment({ ...empty, email: 'ada@example.com', phone: '7135550100', gender: 'FEMALE' }, {})
  assert.equal(noName.ok, false)
  if (!noName.ok) assert.match(noName.error, /first name/)

  const noEmail = buyerForPayment({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: '',
    phone: '7135550100',
    gender: 'FEMALE',
  }, { name: 'Ada Lovelace', phone: '7135550100' })
  assert.equal(noEmail.ok, false)
  if (!noEmail.ok) assert.match(noEmail.error, /email/)

  const noPhone = buyerForPayment({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '',
    gender: 'FEMALE',
  }, { name: 'Ada Lovelace', email: 'ada@example.com' })
  assert.equal(noPhone.ok, false)
  if (!noPhone.ok) assert.match(noPhone.error, /phone/)
})

test('webhook billing details fill a buyer when metadata does not, and metadata wins when it does', () => {
  const billing = readPaymentBilling({
    receipt_email: 'receipt@example.com',
    charges: { data: [{ billing_details: { name: 'Grace Hopper', email: 'Grace@Wallet.test', phone: '+1 713-555-0199' } }] },
  })
  assert.deepEqual(billing, {
    name: 'Grace Hopper',
    email: 'Grace@Wallet.test',
    phone: '+1 713-555-0199',
  })
  const fromBilling = buyerForOrder({
    email: 'hold@example.com',
    holdName: 'Hold Name',
    holdPhone: '555-0100',
    metadata: {},
    billingName: billing.name,
    billingEmail: billing.email,
    billingPhone: billing.phone,
  })
  assert.equal(fromBilling.buyerFirstName, 'Grace')
  assert.equal(fromBilling.buyerLastName, 'Hopper')
  assert.equal(fromBilling.email, 'grace@wallet.test')
  assert.equal(fromBilling.phone, '+1 713-555-0199')
  assert.equal(fromBilling.name, 'Grace Hopper')

  const fromMetadata = buyerForOrder({
    email: 'hold@example.com',
    holdName: 'Hold Name',
    holdPhone: '555-0100',
    metadata: {
      buyer_first_name: 'Ada',
      buyer_last_name: 'Lovelace',
      buyer_email: 'Ada@Example.com',
      buyer_phone: '7135550100',
      buyer_gender: 'FEMALE',
    },
    billingName: 'Grace Hopper',
    billingEmail: 'grace@wallet.test',
    billingPhone: '+1 713-555-0199',
  })
  assert.equal(fromMetadata.buyerFirstName, 'Ada')
  assert.equal(fromMetadata.buyerLastName, 'Lovelace')
  assert.equal(fromMetadata.email, 'ada@example.com')
  assert.equal(fromMetadata.phone, '7135550100')
  assert.equal(fromMetadata.buyerGender, 'FEMALE')

  const metadata = checkoutBuyerMetadata(fromMetadata)
  assert.equal(metadata.buyer_email, 'ada@example.com')
  assert.equal(WALLET_PAYER_REQUEST.requestPayerName, false)
  assert.equal(WALLET_PAYER_REQUEST.requestPayerEmail, false)
  assert.equal(WALLET_PAYER_REQUEST.requestPayerPhone, false)
  assert.equal('requestShipping' in WALLET_PAYER_REQUEST, false)
})

test('the wallet sheet is not asked for a contact, and the form supplies the buyer', () => {
  const options = expressCheckoutOptions(IPHONE)
  assert.equal(options.emailRequired, false)
  assert.equal(options.phoneNumberRequired, false)
  assert.equal('shippingAddressRequired' in options, false)
  assert.equal('billingAddressRequired' in options, false)

  const checkout = readFileSync(new URL('../../components/event/EmbeddedCheckout.tsx', import.meta.url), 'utf8')
  assert.equal(checkout.includes('payerEmail'), false)
  assert.equal(checkout.includes('payerPhone'), false)
  assert.equal(checkout.includes('payerName'), false)
  const pay = checkout.slice(checkout.indexOf('function onPay'))
  const gateAt = pay.indexOf('paymentContactGate')
  const showAt = pay.indexOf('walletRequest.current.show()')
  assert.ok(gateAt >= 0 && showAt > gateAt)

  const fulfill = readFileSync(new URL('../../lib/tickets/fulfill.ts', import.meta.url), 'utf8')
  const events = readFileSync(new URL('../../lib/tickets/stripe-events.ts', import.meta.url), 'utf8')
  assert.equal(fulfill.includes('payerEmail'), false)
  assert.equal(fulfill.includes('payerPhone'), false)
  assert.equal(events.includes('payerEmail'), false)
  assert.equal(events.includes('payerPhone'), false)
  assert.match(fulfill, /session\.metadata/)
})

test('confirmPayment and redirect methods wait for name, email, phone, and gender', () => {
  assert.deepEqual(CHECKOUT_SECTION_ORDER, [
    'order-summary',
    'buyer-fields',
    'attendee-questions',
    'payment-method',
    'total-due',
    'pay',
  ])

  const empty = paymentContactGate(
    { firstName: ' ', lastName: '', email: '', phone: '', gender: '' },
    'confirm',
  )
  assert.equal(empty.ok, false)
  if (!empty.ok) {
    assert.equal(empty.field, 'firstName')
    assert.equal(empty.errors.firstName, 'Enter a first name.')
    assert.equal(empty.errors.lastName, 'Enter a last name.')
    assert.equal(empty.errors.email, 'Enter a valid email address.')
    assert.equal(empty.errors.phone, 'Enter a phone number.')
    assert.equal(empty.errors.gender, GENDER_REQUIRED_ERROR)
  }

  const format = paymentContactGate({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'not-an-email',
    phone: '555-0100',
    gender: 'FEMALE',
  }, 'confirm')
  assert.equal(format.ok, false)
  if (!format.ok) {
    assert.equal(format.field, 'email')
    assert.equal(format.errors.email, 'Enter a valid email address.')
    assert.equal(format.errors.phone, 'Enter a valid phone number.')
    assert.equal(format.errors.gender, undefined)
  }

  const ready = paymentContactGate({
    firstName: ' Ada ',
    lastName: 'Lovelace',
    email: 'Ada@Example.com',
    phone: '(713) 555-0100',
    gender: 'PREFER_NOT_TO_SAY',
  }, 'confirm')
  assert.equal(ready.ok, true)
  if (!ready.ok || !ready.buyer) return
  assert.equal(ready.buyer.firstName, 'Ada')
  assert.equal(ready.buyer.email, 'ada@example.com')
  assert.equal(ready.buyer.phone, '(713) 555-0100')
  assert.equal(ready.buyer.gender, 'PREFER_NOT_TO_SAY')
  assert.deepEqual(checkoutBillingDetails(ready.buyer), {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '(713) 555-0100',
  })

  for (const id of REDIRECT_PAYMENT_METHOD_IDS) {
    assert.equal(paymentAttemptKind('more', id), 'confirm')
  }
  assert.equal(paymentAttemptKind('card', 'card'), 'confirm')
  assert.equal(paymentAttemptKind('wallet', 'cashapp'), 'wallet')
  assert.equal(paymentAttemptKind('more', 'google_pay'), 'wallet')

  const sheet = readFileSync(new URL('../../components/event/TicketSheet.tsx', import.meta.url), 'utf8')
  const checkout = sheet.slice(sheet.indexOf('data-testid="checkout-step"'))
  const markers = [
    'data-testid="order-summary"',
    '<BuyerFields',
    'data-testid="attendee-questions"',
    '<EmbeddedCheckout',
    'data-testid="payment-method"',
    'data-testid="total-due"',
    'data-testid="pay-total"',
  ]
  let at = -1
  for (const marker of markers) {
    const next = checkout.indexOf(marker)
    assert.ok(next > at, `${marker} is out of checkout order`)
    at = next
  }
  const payBar = checkout.slice(checkout.indexOf("step === 'checkout'"))
  assert.equal(payBar.includes('<GenderField'), false)
  assert.equal(checkout.includes("payMode !== 'wallet'"), false)
})

test('a wallet uses the form for name, email, and phone, and a typed field still has to be valid', () => {
  const blank = paymentContactGate(
    { firstName: '', lastName: '', email: '', phone: '', gender: 'MALE' },
    'wallet',
  )
  assert.equal(blank.ok, false)
  if (!blank.ok) {
    assert.equal(blank.field, 'firstName')
    assert.equal(blank.errors.firstName, 'Enter a first name.')
    assert.equal(blank.errors.lastName, 'Enter a last name.')
    assert.equal(blank.errors.email, 'Enter a valid email address.')
    assert.equal(blank.errors.phone, 'Enter a phone number.')
    assert.equal(blank.errors.gender, undefined)
  }

  const missingGender = paymentContactGate({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '7135550100',
    gender: '',
  }, 'wallet')
  assert.equal(missingGender.ok, false)
  if (!missingGender.ok) {
    assert.equal(missingGender.field, 'gender')
    assert.equal(missingGender.errors.gender, GENDER_REQUIRED_ERROR)
    assert.equal(missingGender.errors.email, undefined)
  }

  const typedEmail = paymentContactGate({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@',
    phone: '7135550100',
    gender: 'FEMALE',
  }, 'wallet')
  assert.equal(typedEmail.ok, false)
  if (!typedEmail.ok) {
    assert.equal(typedEmail.field, 'email')
    assert.equal(typedEmail.errors.email, 'Enter a valid email address.')
  }

  const typed = paymentContactGate({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '7135550100',
    gender: 'FEMALE',
  }, 'wallet')
  assert.equal(typed.ok, true)
  if (!typed.ok || !typed.buyer) return
  assert.equal(typed.buyer.firstName, 'Ada')
  assert.equal(typed.buyer.phone, '7135550100')
  assert.equal(typed.buyer.gender, 'FEMALE')
})

test('an impossible email ending blocks wallet and card pay on the email field', () => {
  const message = blockedEmailTldMessage('name@gmail.con')
  assert.equal(message, "Check the email address. .con isn't a real ending, so the tickets would never arrive.")
  for (const attempt of ['confirm', 'wallet'] as const) {
    const gate = paymentContactGate({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'name@gmail.con',
      phone: '7135550100',
      gender: 'FEMALE',
    }, attempt)
    assert.equal(gate.ok, false)
    if (!gate.ok) {
      assert.equal(gate.field, 'email')
      assert.equal(gate.errors.email, message)
    }
  }

  const suggestedOnly = paymentContactGate({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'name@gmail.co',
    phone: '7135550100',
    gender: 'FEMALE',
  }, 'confirm')
  assert.equal(suggestedOnly.ok, true)
})
