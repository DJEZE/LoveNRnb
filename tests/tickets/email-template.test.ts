import './env'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { NextRequest } from 'next/server'
import test from 'node:test'
import { SAMPLE_BANNER, SUPPORT_EMAIL } from '../../lib/tickets/config'
import {
  DOOR_LINE,
  LIVE_LOGO_DISPLAY_PX,
  LIVE_LOGO_PATH,
  RECEIPT_LINE,
  SERVICE_FEE_LABEL,
  buildApologyEmail,
  buildTicketEmail,
  orderReceiptLines,
} from '../../lib/tickets/email-template'
import { buyerFeeQuote } from '../../lib/tickets/buyer-fee'
import { loadSigningKeys, signTicketToken } from '../../lib/tickets/qr'
import { TICKET_QR_PIXELS, ticketQrPng, ticketQrUrl } from '../../lib/tickets/qr-image'

const venue = {
  name: 'Riviere Austin',
  address: '100 Sample Street',
  city: 'Austin',
  state: 'TX',
  postalCode: '78702',
  timezone: 'America/Chicago',
}

const startsAt = new Date('2027-04-18T02:00:00.000Z')
const doorsAt = new Date('2027-04-18T01:00:00.000Z')
const endsAt = new Date('2027-04-18T05:00:00.000Z')
const quote = buyerFeeQuote(4500 + 7500, 2)

function sampleEmail(overrides?: Partial<Parameters<typeof buildTicketEmail>[0]>) {
  return buildTicketEmail({
    origin: 'https://lovenrnb.com',
    publicNumber: 'LNR-1042',
    eventName: 'LoveNRnB Live: US vs. UK R&B',
    eventSlug: 'us-vs-uk',
    isSample: false,
    agePolicy: '18+',
    startsAt,
    doorsAt,
    endsAt,
    venue,
    heroImageUrl: 'https://cdn.example.com/flyer.jpg',
    currency: 'usd',
    lines: orderReceiptLines({
      items: [
        { ticketType: { name: 'General Admission' }, quantity: 1, lineTotalCents: 4500 },
        { ticketType: { name: 'VIP' }, quantity: 1, lineTotalCents: 7500 },
      ],
      faceCents: quote.subtotalCents,
      discountCents: 0,
      buyerFeeCents: quote.feeCents,
    }),
    totalCents: quote.totalCents,
    tickets: [
      {
        ticketTypeName: 'General Admission',
        holderName: 'Alex Morgan',
        passUrl: 'https://lovenrnb.com/pass/token-one',
        qrSrc: 'https://lovenrnb.com/api/tickets/qr/token-one',
        attachmentName: 'ticket-1.png',
      },
      {
        ticketTypeName: 'VIP',
        holderName: 'Sam Rivera',
        passUrl: 'https://lovenrnb.com/pass/token-two',
        qrSrc: 'https://lovenrnb.com/api/tickets/qr/token-two',
        attachmentName: 'ticket-2.png',
      },
    ],
    walletUrl: null,
    stampedAt: new Date('2026-12-04T00:00:00.000Z'),
    ...overrides,
  })
}

const forbidden = /coming soon|demo pass|demo\)|not available in this preview|Transfers are not open|Google Wallet pass/i

test('ticket email is a branded receipt with an inline flyer and QR', () => {
  const mail = sampleEmail()
  assert.equal(mail.subject, "You're in: LoveNRnB Live: US vs. UK R&B tickets")
  assert.doesNotMatch(mail.subject, /LNR-1042/)
  assert.match(mail.preheader, /Apple Wallet or Google Wallet/)
  assert.match(mail.preheader, /Screenshots aren't accepted/)
  assert.doesNotMatch(mail.preheader, /Screenshots work too|Show this QR at the door/)
  assert.match(mail.html, new RegExp(`>${mail.preheader.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  assert.match(mail.html, /display:none/)
  assert.match(mail.html, new RegExp(`src="https://lovenrnb.com${LIVE_LOGO_PATH}"`))
  assert.match(mail.html, /alt="LoveNRnB Live"/)
  assert.match(mail.html, new RegExp(`width="${LIVE_LOGO_DISPLAY_PX}"`))
  assert.match(mail.html, new RegExp(`height="${LIVE_LOGO_DISPLAY_PX}"`))
  assert.equal(LIVE_LOGO_DISPLAY_PX * 2, 180)

  const flyer = mail.html.match(/<img src="https:\/\/cdn\.example\.com\/flyer\.jpg"[^>]*>/)
  assert.ok(flyer, 'flyer image')
  assert.match(flyer[0], /width="600"/)
  assert.match(flyer[0], /width:100%/)
  assert.match(flyer[0], /height:auto/)
  assert.doesNotMatch(flyer[0], /max-height|object-fit/)
  assert.match(flyer[0], /alt="LoveNRnB Live: US vs\. UK R&amp;B flyer"/)

  assert.match(mail.html, /Saturday, April 17, 2027/)
  assert.match(mail.html, /Show 9:00 PM CDT/)
  assert.match(mail.html, /Doors 8:00 PM CDT/)
  assert.match(mail.html, /Riviere Austin/)
  assert.match(mail.html, /100 Sample Street, Austin, TX 78702/)
  assert.match(mail.html, /https:\/\/www\.google\.com\/maps\/search\/\?api=1&amp;query=/)
  assert.match(mail.html, />18\+</)
  assert.match(mail.html, /LNR-1042/)
  assert.match(mail.html, new RegExp(SERVICE_FEE_LABEL.replace(/[()]/g, '\\$&')))
  assert.match(mail.html, /General Admission × 1/)
  assert.match(mail.html, /VIP × 1/)
  assert.match(mail.html, /\$45\.00/)
  assert.match(mail.html, /\$75\.00/)
  assert.match(mail.html, /Total paid/)
  assert.match(mail.text, /Total paid — \$/)

  assert.match(mail.html, /width="280"/)
  assert.match(mail.html, /QR code for Alex Morgan, General Admission/)
  assert.match(mail.html, /QR code for Sam Rivera, VIP/)
  assert.match(mail.html, /https:\/\/lovenrnb.com\/pass\/token-one/)
  assert.match(mail.html, />View ticket</)
  assert.match(mail.html, /ticket-1\.png/)
  assert.match(mail.html, new RegExp(DOOR_LINE.replace(/\./g, '\\.')))
  assert.doesNotMatch(mail.html, /Add to Google Wallet/)
  assert.doesNotMatch(mail.text, /Add to Google Wallet/)
  assert.doesNotMatch(`${mail.html}\n${mail.text}`, /screenshots work|save an image|screen shot/i)
  assert.match(`${mail.html}\n${mail.text}`, /Screenshots aren't accepted/)
  assert.doesNotMatch(`${mail.html}\n${mail.text}\n${mail.subject}`, forbidden)
  assert.doesNotMatch(mail.html, /SAMPLE_BANNER|This is a sample/)

  assert.match(mail.html, /Add to Google Calendar/)
  assert.match(mail.html, /calendar\.google\.com\/calendar\/render\?action=TEMPLATE&amp;/)
  assert.match(mail.googleCalendarUrl, /dates=20270417T210000%2F20270418T000000/)
  assert.match(mail.googleCalendarUrl, /ctz=America%2FChicago/)
  assert.match(mail.ics, /DTSTART;TZID=America\/Chicago:20270417T210000/)
  assert.match(mail.ics, /DTEND;TZID=America\/Chicago:20270418T000000/)
  assert.doesNotMatch(mail.ics, /DTSTART(?:;TZID=[^:\r\n]*)?:\d{8}T\d{6}Z/)
  assert.doesNotMatch(mail.ics, /DTEND(?:;TZID=[^:\r\n]*)?:\d{8}T\d{6}Z/)
  assert.match(mail.ics, /SUMMARY:LoveNRnB Live: US vs\. UK R&B/)
  assert.equal(mail.icsFilename, 'us-vs-uk.ics')
  assert.match(mail.text, /A calendar file is attached \(us-vs-uk\.ics\)/)

  assert.match(mail.html, new RegExp(SUPPORT_EMAIL.replace('.', '\\.')))
  assert.match(mail.html, /LoveNRnB, Houston, TX/)
  assert.match(mail.html, new RegExp(RECEIPT_LINE.replace(/\./g, '\\.')))
  assert.match(mail.text, /LoveNRnB, Houston, TX/)
  assert.match(mail.text, /This message is your ticket receipt/)
})

test('sample banner stays, and Google Wallet appears only as a real button', () => {
  const hidden = sampleEmail({
    isSample: true,
    hideAddress: true,
    heroImageUrl: 'javascript:alert(1)',
    walletUrl: 'https://pay.google.com/gp/v/save/eyJhbGciOiJSUzI1NiJ9.demo',
  })
  assert.match(hidden.html, new RegExp(SAMPLE_BANNER.replace(/\./g, '\\.')))
  assert.match(hidden.text, /This is a sample/)
  assert.doesNotMatch(hidden.html, /100 Sample Street/)
  assert.match(hidden.html, /Riviere Austin/)
  assert.match(hidden.html, /Austin, TX/)
  assert.doesNotMatch(hidden.html, /flyer\.jpg|javascript:/)
  assert.match(hidden.html, /Add to Google Wallet/)
  assert.match(hidden.html, /https:\/\/pay\.google\.com\/gp\/v\/save\//)
  assert.doesNotMatch(hidden.html, /demo pass|coming soon|\(demo\)/)
  assert.doesNotMatch(hidden.text, /demo pass|coming soon/)

  const plain = sampleEmail({ walletUrl: 'not a url' })
  assert.doesNotMatch(plain.html, /Add to Google Wallet/)
})

test('a discount is its own line and a zero service fee is still listed', () => {
  const lines = orderReceiptLines({
    items: [{ ticketType: { name: 'GA' }, quantity: 2, lineTotalCents: 5000 }],
    faceCents: 5000,
    discountCents: 500,
    buyerFeeCents: 0,
  })
  assert.deepEqual(lines.map((line) => line.label), ['GA × 2', 'Discount', SERVICE_FEE_LABEL])
  const mail = sampleEmail({
    lines,
    totalCents: 4500,
    heroImageUrl: null,
  })
  assert.match(mail.html, /Discount/)
  assert.match(mail.html, /-\$5\.00/)
  assert.match(mail.html, new RegExp(`${SERVICE_FEE_LABEL.replace(/[()]/g, '\\$&')}[\\s\\S]*\\$0\\.00`))
  assert.doesNotMatch(mail.html, /cdn\.example\.com/)
})

test('refund email keeps the sold-out meaning and drops the ticket wording', () => {
  const mail = buildApologyEmail({
    origin: 'https://lovenrnb.com',
    publicNumber: 'LNR-9',
    eventName: 'LoveNRnB Live',
    isSample: true,
    doorsAt,
    venue,
    heroImageUrl: 'https://cdn.example.com/flyer.jpg',
    totalCents: 2606,
    currency: 'usd',
  })
  assert.equal(mail.subject, 'Refund for LoveNRnB Live (LNR-9)')
  assert.match(mail.html, /Your payment is being refunded/)
  assert.match(mail.html, /sold out while the payment was confirming/)
  assert.match(mail.html, /refunded to the same card/)
  assert.match(mail.text, /sold out while the payment was confirming/)
  assert.match(mail.text, /refunded to the same card/)
  assert.match(mail.html, /alt="LoveNRnB Live"/)
  assert.match(mail.html, /src="https:\/\/lovenrnb.com\/apple-touch-icon\.png"/)
  assert.match(mail.html, /https:\/\/cdn\.example\.com\/flyer\.jpg/)
  assert.match(mail.html, /width:100%/)
  assert.match(mail.html, new RegExp(SUPPORT_EMAIL.replace('.', '\\.')))
  assert.match(mail.html, /LoveNRnB, Houston, TX/)
  assert.match(mail.html, /This message is your refund notice/)
  assert.match(mail.text, /Amount \$26\.06/)
  assert.doesNotMatch(`${mail.html}\n${mail.text}`, /Apple Wallet|coming soon|View ticket|Total paid/)
  assert.match(mail.html, new RegExp(SAMPLE_BANNER.replace(/\./g, '\\.')))
})

test('qr image route serves a retina png for a signed token only', async () => {
  const keys = loadSigningKeys()
  const token = signTicketToken(
    { tid: 'ticket_1', eid: 'event_1', v: 1, kid: keys.kid },
    keys,
  )
  assert.equal(ticketQrUrl('https://lovenrnb.com', token), `https://lovenrnb.com/api/tickets/qr/${encodeURIComponent(token)}`)
  const png = await ticketQrPng(token)
  assert.equal(png.readUInt32BE(16), TICKET_QR_PIXELS)
  assert.equal(png.readUInt32BE(20), TICKET_QR_PIXELS)

  const { GET } = await import('../../app/api/tickets/qr/[token]/route')
  const ok = await GET(new NextRequest('http://127.0.0.1/api/tickets/qr/x'), { params: Promise.resolve({ token }) })
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('content-type'), 'image/png')
  const body = Buffer.from(await ok.arrayBuffer())
  assert.equal(body.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(body.readUInt32BE(16), TICKET_QR_PIXELS)

  const bad = await GET(new NextRequest('http://127.0.0.1/api/tickets/qr/nope'), { params: Promise.resolve({ token: 'nope' }) })
  assert.equal(bad.status, 404)

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  const foreign = signTicketToken(
    { tid: 'ticket_1', eid: 'event_1', v: 1, kid: 'other' },
    { kid: 'other', privateKey },
  )
  assert.ok(publicKey)
  const rejected = await GET(new NextRequest('http://127.0.0.1/api/tickets/qr/x'), { params: Promise.resolve({ token: foreign }) })
  assert.equal(rejected.status, 404)
})
