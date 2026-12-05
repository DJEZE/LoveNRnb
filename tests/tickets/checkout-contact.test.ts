import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buyerForOrder,
  buyerForPayment,
  checkoutBuyerMetadata,
  GENDER_REQUIRED_ERROR,
  requireCheckoutGender,
} from '../../lib/tickets/buyer'
import { expressCheckoutOptions } from '../../lib/tickets/wallet-ui'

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

test('Apple Pay is asked for an email and a phone number', () => {
  const options = expressCheckoutOptions(IPHONE)
  assert.equal(options.emailRequired, true)
  assert.equal(options.phoneNumberRequired, true)
})
