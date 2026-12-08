import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parsePublicCheckout } from '../../lib/tickets/buyer'
import { paymentContactGate } from '../../lib/tickets/checkout-fields'
import {
  BLOCKED_EMAIL_TLDS,
  POPULAR_EMAIL_DOMAINS,
  blockedEmailTldMessage,
  editDistance,
  suggestEmail,
} from '../../lib/tickets/email-typo'

const ready = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  phone: '7135550100',
  gender: 'FEMALE',
}

test('edit distance counts a missing letter, a substitution, and a swap', () => {
  assert.equal(editDistance('', ''), 0)
  assert.equal(editDistance('gmail', 'gmail'), 0)
  assert.equal(editDistance('gmail', ''), 5)
  assert.equal(editDistance('gmail', 'gmai'), 1)
  assert.equal(editDistance('gmail', 'gmial'), 2)
  assert.equal(editDistance('gmail', 'gamil'), 2)
  assert.equal(editDistance('com', 'con'), 1)
  assert.equal(editDistance('com', 'cmo'), 2)
  assert.equal(editDistance('com', 'comm'), 1)
  assert.equal(editDistance('com', 'om'), 1)
  assert.equal(editDistance('com', 'vom'), 1)
  assert.equal(editDistance('com', 'xom'), 1)
  assert.equal(editDistance('com', 'co'), 1)
  assert.equal(editDistance('net', 'ner'), 1)
  assert.equal(editDistance('net', 'nte'), 2)
})

test('a mistyped popular domain suggests the address the buyer meant', () => {
  const fixes: Array<[string, string]> = [
    ['name@gmail.con', 'name@gmail.com'],
    ['name@gmail.cmo', 'name@gmail.com'],
    ['name@gmail.comm', 'name@gmail.com'],
    ['name@gmail.om', 'name@gmail.com'],
    ['name@gmail.vom', 'name@gmail.com'],
    ['name@gmail.xom', 'name@gmail.com'],
    ['name@gmail.co', 'name@gmail.com'],
    ['name@yahoo.co', 'name@yahoo.com'],
    ['name@hotmail.co', 'name@hotmail.com'],
    ['name@icloud.co', 'name@icloud.com'],
    ['name@outlook.co', 'name@outlook.com'],
    ['name@comcast.ner', 'name@comcast.net'],
    ['name@att.nte', 'name@att.net'],
    ['name@sbcglobal.ner', 'name@sbcglobal.net'],
    ['name@gmial.com', 'name@gmail.com'],
    ['name@gamil.com', 'name@gmail.com'],
    ['name@gnail.com', 'name@gmail.com'],
    ['name@gmal.com', 'name@gmail.com'],
    ['name@yaho.com', 'name@yahoo.com'],
    ['name@yahooo.com', 'name@yahoo.com'],
    ['name@hotmial.com', 'name@hotmail.com'],
    ['name@outlok.com', 'name@outlook.com'],
    ['name@icoud.com', 'name@icloud.com'],
    ['name@gmial.con', 'name@gmail.com'],
    ['Name@Gmail.CON', 'Name@gmail.com'],
    ['  name@gmail.con  ', 'name@gmail.com'],
  ]

  for (const domain of POPULAR_EMAIL_DOMAINS) {
    const [sld, tld] = domain.split('.')
    const typo = tld === 'com' ? 'con' : 'nte'
    fixes.push([`fan@${sld}.${typo}`, `fan@${domain}`])
  }

  for (const [typed, meant] of fixes) {
    assert.equal(suggestEmail(typed), meant, typed)
  }
})

test('a correct address, a real .co, and an unrelated domain are left alone', () => {
  const leftAlone = [
    'name@gmail.com',
    'Name@Gmail.com',
    'name@yahoo.com',
    'name@hotmail.com',
    'name@outlook.com',
    'name@icloud.com',
    'name@aol.com',
    'name@live.com',
    'name@me.com',
    'name@msn.com',
    'name@comcast.net',
    'name@att.net',
    'name@sbcglobal.net',
    'name@example.com',
    'name@example.con',
    'name@company.co',
    'name@me.co',
    'name@mail.com',
    'name@google.com',
    'name@gmail.co.uk',
    'name@gmail.org',
    'name@gmail.cm',
    'name@love.com',
    'not-an-email',
    'name@gmail',
    'name@',
    '@gmail.com',
    'a@b@gmail.com',
    '',
  ]
  for (const typed of leftAlone) {
    assert.equal(suggestEmail(typed), null, typed)
  }
})

test('endings that cannot deliver mail are refused, and real ones are not', () => {
  for (const tld of BLOCKED_EMAIL_TLDS) {
    const email = `name@gmail.${tld}`
    const message = `Check the email address. .${tld} isn't a real ending, so the tickets would never arrive.`
    assert.equal(blockedEmailTldMessage(email), message)
    assert.equal(blockedEmailTldMessage(`Name@Gmail.${tld.toUpperCase()}`), message)

    const parsed = parsePublicCheckout({ ...ready, email })
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.equal(parsed.error, message)

    for (const attempt of ['confirm', 'wallet'] as const) {
      const gate = paymentContactGate({ ...ready, email }, attempt)
      assert.equal(gate.ok, false)
      if (!gate.ok) {
        assert.equal(gate.field, 'email')
        assert.equal(gate.errors.email, message)
      }
    }
  }

  for (const email of ['name@gmail.com', 'name@gmail.co', 'name@gmail.om', 'name@comcast.ner', 'name@att.nte', 'name@company.co', 'ada@example.com']) {
    assert.equal(blockedEmailTldMessage(email), null, email)
    const parsed = parsePublicCheckout({ ...ready, email })
    assert.equal(parsed.ok, true, email)
  }
})

test('checkout and the payment intent check the ending before a charge is created', () => {
  for (const file of [
    'lib/tickets/buyer.ts',
    'lib/tickets/checkout.ts',
    'lib/tickets/checkout-multi.ts',
    'lib/tickets/checkout-fields.ts',
  ]) {
    const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
    assert.match(source, /blockedEmailTldMessage/)
  }

  const payment = readFileSync(new URL('../../lib/tickets/embedded-payment.ts', import.meta.url), 'utf8')
  const parsedAt = payment.indexOf('parsePublicCheckout')
  const reservedAt = payment.indexOf('reserveMultiHolds')
  assert.ok(parsedAt >= 0 && reservedAt > parsedAt)

  const checkout = readFileSync(new URL('../../components/event/EmbeddedCheckout.tsx', import.meta.url), 'utf8')
  const pay = checkout.slice(checkout.indexOf('function onPay'))
  const gateAt = pay.indexOf('paymentContactGate')
  const showAt = pay.indexOf('walletRequest.current.show()')
  const confirmAt = pay.indexOf('void pay(')
  assert.ok(gateAt >= 0 && showAt > gateAt && confirmAt > gateAt)

  const sheet = readFileSync(new URL('../../components/event/TicketSheet.tsx', import.meta.url), 'utf8')
  assert.match(sheet, /your tickets are sent here/)
  assert.match(sheet, /did you mean/)
  assert.match(sheet, /suggestEmail/)
})
