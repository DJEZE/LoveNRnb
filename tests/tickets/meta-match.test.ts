import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { buyerLocation } from '../../lib/meta/buyer-location'
import { buildCapiUserData, type CapiPurchaseParams } from '../../lib/meta/capi'
import { sendOrderPurchaseOnce } from '../../lib/meta/capi-order'
import { metaMatchMetadata } from '../../lib/meta/events'
import { hashLocation, hashedExternalId, normalizeCity, normalizeCountry, normalizeState, normalizeZip, requestMatch } from '../../lib/meta/match'
import { browserSha256, nextClickCookie } from '../../lib/meta/visitor'

process.env.META_CONVERSIONS_API_ACCESS_TOKEN = 'token_for_tests_only'
const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex')
const VISITOR = '123e4567-e89b-42d3-a456-426614174000'
const CLICK = 'fb.1.1767170000000.IwAR0abc_DEF-9'

test('location parts are normalized to Meta’s rules', () => {
  assert.deepEqual(['New Orleans', ' St. Louis ', "Coeur d'Alene", 'San José', '  ', null].map(normalizeCity), ['neworleans', 'stlouis', 'coeurdalene', 'sanjosé', null, null])
  assert.deepEqual(['TX', 'Tx.', 'Texas', 'new york', 'District of Columbia', 'Somewhere', '', null].map(normalizeState), ['tx', 'tx', 'tx', 'ny', 'dc', null, null, null])
  assert.deepEqual(['US', ' us ', 'USA', null].map(normalizeCountry), ['us', 'us', null, null])
  assert.equal(normalizeZip('77002-1234', 'US'), '77002')
  assert.equal(normalizeZip('02134', null), '02134')
  assert.equal(normalizeZip('770', 'US'), null)
  assert.equal(normalizeZip('SW1A 1AA', 'GB'), 'sw1a1aa')
})

test('location is sent hashed only, and missing parts are left out', () => {
  assert.deepEqual(hashLocation({ city: 'New Orleans', state: 'LA', zip: '70112-0001', country: 'US' }), { zp: sha('70112'), ct: sha('neworleans'), st: sha('la'), country: sha('us') })
  assert.deepEqual(hashLocation({ zip: '77494', country: 'US' }), { zp: sha('77494'), st: sha('tx'), country: sha('us') })
  assert.deepEqual(hashLocation(null), {})
})

test('external_id: account, then browser ID, then fbp, and the browser makes the same hash', async () => {
  assert.equal(hashedExternalId({ clerkUserId: 'user_Abc', visitorId: VISITOR, fbp: 'fb.1.1.1' }), sha('user_Abc'))
  assert.equal(hashedExternalId({ visitorId: VISITOR, fbp: 'fb.1.1.1' }), sha(VISITOR))
  assert.equal(hashedExternalId({ visitorId: 'junk', fbp: 'fb.1.1.1' }), sha('fb.1.1.1'))
  assert.equal(hashedExternalId({}), null)
  assert.equal(await browserSha256(VISITOR), sha(VISITOR))
  assert.deepEqual(buildCapiUserData({ externalId: 'user_Abc' }), {}, 'a raw ID is never sent')
  assert.deepEqual(metaMatchMetadata({ externalId: 'user_Abc' }), {})
})

test('fbclid is saved once per click, keeping its case and first time', () => {
  assert.equal(nextClickCookie('?utm_source=ig&fbclid=IwAR0abc_DEF-9', null, 1767170000000), CLICK)
  assert.equal(nextClickCookie('?fbclid=IwAR0abc_DEF-9', CLICK, 1999999999999), null)
  assert.equal(nextClickCookie('?fbclid=newer', CLICK, 5), 'fb.1.5.newer')
  assert.equal(nextClickCookie('?utm_source=ig', CLICK, 5), null)
  assert.equal(nextClickCookie('?fbclid=a;b', null, 5), null)
})

test('request signals: Meta’s _fbc wins, our click cookie fills in, first forwarded IP is used', () => {
  const req = (cookie: string, headers: Record<string, string> = {}) => new NextRequest('http://localhost/x', { headers: { cookie, 'user-agent': 'UA', ...headers } })
  const saved = metaMatchMetadata(requestMatch(req(`_fbp=fb.1.1.1; lnr_fbc=${CLICK}; lnr_vid=${VISITOR}`, { 'x-forwarded-for': '203.0.113.9, 10.0.0.1', 'x-real-ip': '10.0.0.2' })))
  assert.deepEqual(saved, { fbp: 'fb.1.1.1', fbc: CLICK, client_ip: '203.0.113.9', client_ua: 'UA', ext_id: sha(VISITOR) })
  assert.equal(requestMatch(req(`_fbc=fb.1.2.meta; lnr_fbc=${CLICK}`)).fbc, 'fb.1.2.meta')
  assert.equal(requestMatch(req('', { 'x-real-ip': '10.0.0.2' }), 'user_Abc').clientIp, '10.0.0.2')
  const longest = metaMatchMetadata(requestMatch(req(`lnr_fbc=fb.1.1767170000000.${'a'.repeat(450)}`, { 'user-agent': 'x'.repeat(900) })))
  assert.ok(longest.fbc && Object.values(longest).every((v) => v.length <= 500), 'fits Stripe metadata')
})

test('billing lookup: slow, failing or free orders give no location and never throw', async () => {
  const warn = console.warn
  const logs: string[] = []
  console.warn = (line: string) => { logs.push(line) }
  try {
    assert.equal(await buyerLocation('pi_1', () => new Promise(() => {}), 20), null)
    assert.equal(await buyerLocation('pi_1', async () => { throw new Error('no such buyer@example.com') }), null)
    assert.equal(await buyerLocation('free_1', async () => { throw new Error('must not be called') }), null)
    assert.deepEqual(logs.map((l) => JSON.parse(l).reason), ['timeout', 'error'])
    assert.ok(!logs.join('').includes('buyer@'))
  } finally { console.warn = warn }
})

function orderWith(extra: Record<string, unknown>) {
  const order = {
    id: 'o1', email: 'a@example.com', phone: null, buyerPhone: null, buyerFirstName: 'A', buyerLastName: 'B', clerkUserId: null, items: [],
    tickets: [{ ticketType: { event: { id: 'e1', name: 'Night', slug: 'night', venue: { city: 'Austin', state: 'TX' } } } }], ...extra,
  }
  ;(globalThis as unknown as { ticketPrisma: unknown }).ticketPrisma = { order: { findUnique: async () => order }, $queryRaw: async () => [{ id: 'o1' }], $executeRaw: async () => 1 }
}
async function sentUser(metadata: Record<string, string>, location: typeof buyerLocation) {
  let seen: CapiPurchaseParams | undefined
  const out = await sendOrderPurchaseOnce('o1', { amount_total: 2349, payment_intent: 'pi_1', metadata }, {
    location, send: async (p) => { seen = p; return { ok: true, eventId: 'x', eventsReceived: 1, fbtraceId: null, attempts: 1 } },
  })
  assert.equal(out, 'sent')
  return buildCapiUserData(seen!.user)
}

test('server Purchase: checkout signals raw, everything personal hashed, never the venue’s city', async () => {
  orderWith({ clerkUserId: 'user_Abc', customer: { city: 'Houston, TX' } })
  const metadata = { fbp: 'fb.1.1.1', fbc: CLICK, client_ip: '203.0.113.9', client_ua: 'UA', ext_id: sha(VISITOR) }
  const full = await sentUser(metadata, async () => ({ city: 'New Orleans', state: 'LA', zip: '70112', country: 'US' }))
  assert.deepEqual(full, {
    em: sha('a@example.com'), fn: sha('a'), ln: sha('b'), zp: sha('70112'), ct: sha('neworleans'), st: sha('la'), country: sha('us'),
    external_id: sha(VISITOR), client_ip_address: '203.0.113.9', client_user_agent: 'UA', fbc: CLICK, fbp: 'fb.1.1.1',
  })
  const noLookup = await sentUser({}, async () => null)
  assert.equal(noLookup.ct, sha('houston'), 'the account’s own city fills in')
  assert.equal(noLookup.external_id, sha('user_Abc'), 'older payments use the order’s account')
  assert.ok(!('st' in noLookup) && !('zp' in noLookup))
  orderWith({})
  assert.ok(!('ct' in await sentUser({}, async () => null)))
})

test('pixel: contact details and external_id go together, the server’s ID wins, raw IDs never', async () => {
  const calls: unknown[][] = []
  ;(globalThis as unknown as { window: unknown }).window = { fbq: (...args: unknown[]) => { calls.push(args) } }
  const { currentExternalId, setAdvancedMatching, setExternalId } = await import('../../lib/meta/pixel')
  setExternalId('user_Abc', 'account')
  assert.equal(calls.length, 0)
  setExternalId(sha(VISITOR), 'guest')
  setAdvancedMatching({ email: 'a@example.com' })
  assert.deepEqual(calls.at(-1)?.[2], { em: 'a@example.com', external_id: sha(VISITOR) })
  setExternalId(sha('user_Abc'), 'account')
  assert.deepEqual(calls.at(-1)?.[2], { em: 'a@example.com', external_id: sha('user_Abc') })
  setExternalId(null, 'account')
  assert.equal(currentExternalId(), sha(VISITOR))
})

test('both hosted checkout routes store the signals', () => {
  for (const name of ['checkout', 'checkout-multi']) {
    assert.match(readFileSync(new URL(`../../app/api/tickets/${name}/route.ts`, import.meta.url), 'utf8'), /attribution: requestMatch\(req, clerkUserId\)/)
    assert.match(readFileSync(new URL(`../../lib/tickets/${name}.ts`, import.meta.url), 'utf8'), /\.\.\.metaMatchMetadata\(input\.attribution/)
  }
})

test('gender and date of birth: hashed, from the buyer only, and left out when not given or under 18', async () => {
  const at = (years: number) => { const d = new Date(new Date().toISOString().slice(0, 10)); d.setUTCFullYear(d.getUTCFullYear() - years); return d }
  orderWith({ buyerGender: 'FEMALE', customer: { city: null, birthday: new Date('1997-02-16') } })
  const sent = await sentUser({}, async () => null)
  assert.equal(sent.ge, sha('f'))
  assert.equal(sent.db, '01acdbf6ec7b4f478a225f1a246e5d6767eeab1a7ffa17f025265b5b94f40f0c', 'Meta’s own example')
  assert.equal(buildCapiUserData({ gender: 'MALE' }).ge, sha('m'))
  for (const gender of ['PREFER_NOT_TO_SAY', 'NON_BINARY', '', null]) assert.deepEqual(buildCapiUserData({ gender }), {})
  for (const birthday of [at(17), at(5), new Date('0097-02-16'), new Date('bad'), null]) assert.deepEqual(buildCapiUserData({ birthday }), {})
  assert.ok('db' in buildCapiUserData({ birthday: at(18) }))
  orderWith({ buyerGender: 'PREFER_NOT_TO_SAY', customer: null })
  const none = await sentUser({}, async () => null)
  assert.ok(!('ge' in none) && !('db' in none))
})

test('names drop punctuation and use one form of each accent', () => {
  assert.deepEqual(buildCapiUserData({ firstName: 'Vale\u0301ry', lastName: "O'Neal" }), { fn: '08e1996b5dd49e62a4b4c010d44e4345592a863bb9f8e3976219bac29417149c', ln: sha('oneal') })
  assert.equal(buildCapiUserData({ lastName: 'Smith-Jones' }).ln, sha('smithjones'))
  assert.deepEqual(buildCapiUserData({ firstName: '-' }), {})
})

test('a card buyer’s ZIP fills in their state, and the city where the ZIP belongs to one', async () => {
  const card = (zip: string, more = {}) => hashLocation({ zip, country: 'US', ...more })
  assert.deepEqual(card('77004'), { zp: sha('77004'), ct: sha('houston'), st: sha('tx'), country: sha('us') })
  assert.deepEqual(card('77494'), { zp: sha('77494'), st: sha('tx'), country: sha('us') }, 'Katy is not called Houston')
  for (const [zip, state] of Object.entries({ '70119': 'la', '19104': 'pa', '78704': 'tx', '10001': 'ny', '90210': 'ca', '30303': 'ga', '60601': 'il', '02139': 'ma', '73301': 'tx', '73102': 'ok', '20001': 'dc', '20190': 'va' })) {
    assert.equal(card(zip).st, sha(state), zip)
  }
  const typed = card('77004', { city: 'Katy', state: 'LA' })
  assert.deepEqual([typed.ct, typed.st], [sha('katy'), sha('la')], 'what the buyer gave wins')
  assert.ok(!('st' in card('00000')) && !('st' in card('96201')), 'unknown and military ZIPs add nothing')
  const france = hashLocation({ zip: '75018', country: 'FR' })
  assert.ok(!('st' in france) && !('ct' in france), 'a Paris code is not Dallas')
  orderWith({ customer: null })
  const order = await sentUser({}, async () => ({ zip: '78704', country: 'US' }))
  assert.deepEqual([order.zp, order.ct, order.st], [sha('78704'), sha('austin'), sha('tx')])
})
