import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { buyerFeeQuote } from '../lib/tickets/buyer-fee'
import { buildApologyEmail, buildTicketEmail, orderReceiptLines } from '../lib/tickets/email-template'
import { signTicketToken } from '../lib/tickets/qr'
import { ticketQrPng } from '../lib/tickets/qr-image'

const outDir = path.resolve(process.argv[2] ?? 'tmp/ticket-email-preview')
const repoRoot = process.cwd()

const { privateKey } = crypto.generateKeyPairSync('ed25519')

function previewToken(ticketId: string): string {
  return signTicketToken(
    { tid: ticketId, eid: 'preview-event', v: 1, kid: 'preview' },
    { kid: 'preview', privateKey },
  )
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true })
  fs.copyFileSync(path.join(repoRoot, 'public/apple-touch-icon.png'), path.join(outDir, 'logo.png'))
  fs.copyFileSync(path.join(repoRoot, 'public/images/hero-concert.jpg'), path.join(outDir, 'flyer.jpg'))

  const gaCents = 4500
  const vipCents = 7500
  const quote = buyerFeeQuote(gaCents + vipCents, 2)
  const startsAt = new Date('2027-04-18T02:00:00.000Z')
  const doorsAt = new Date('2027-04-18T01:00:00.000Z')
  const endsAt = new Date('2027-04-18T05:00:00.000Z')
  const venue = {
    name: 'Riviere Austin',
    address: '1501 E 7th St',
    city: 'Austin',
    state: 'TX',
    postalCode: '78702',
    timezone: 'America/Chicago',
  }
  const tickets = [
    { id: 'preview_ticket_1', type: 'General Admission', holder: 'Alex Morgan', file: 'ticket-1.png' },
    { id: 'preview_ticket_2', type: 'VIP', holder: 'Sam Rivera', file: 'ticket-2.png' },
  ]
  for (const ticket of tickets) {
    const png = await ticketQrPng(previewToken(ticket.id))
    fs.writeFileSync(path.join(outDir, ticket.file), png)
  }

  const lines = orderReceiptLines({
    items: [
      { ticketType: { name: 'General Admission' }, quantity: 1, lineTotalCents: gaCents },
      { ticketType: { name: 'VIP' }, quantity: 1, lineTotalCents: vipCents },
    ],
    faceCents: quote.subtotalCents,
    discountCents: 0,
    buyerFeeCents: quote.feeCents,
  })

  const message = buildTicketEmail({
    origin: 'https://lovenrnb.com',
    publicNumber: 'LNR-1042',
    eventName: 'LoveNRnB Live: US vs. UK R&B',
    eventSlug: 'us-vs-uk-rnb-austin',
    isSample: false,
    agePolicy: '18+',
    startsAt,
    doorsAt,
    endsAt,
    venue,
    heroImageUrl: 'flyer.jpg',
    currency: 'usd',
    lines,
    totalCents: quote.totalCents,
    logoSrc: 'logo.png',
    walletUrl: null,
    stampedAt: new Date('2026-12-04T22:00:00.000Z'),
    tickets: tickets.map((ticket) => ({
      ticketTypeName: ticket.type,
      holderName: ticket.holder,
      passUrl: `https://lovenrnb.com/pass/${previewToken(ticket.id)}`,
      qrSrc: ticket.file,
      attachmentName: ticket.file,
    })),
  })

  const apology = buildApologyEmail({
    origin: 'https://lovenrnb.com',
    publicNumber: 'LNR-1043',
    eventName: 'LoveNRnB Live: US vs. UK R&B',
    isSample: false,
    doorsAt,
    venue,
    heroImageUrl: 'flyer.jpg',
    totalCents: quote.totalCents,
    currency: 'usd',
    logoSrc: 'logo.png',
  })

  const htmlPath = path.join(outDir, 'index.html')
  const textPath = path.join(outDir, 'index.txt')
  const icsPath = path.join(outDir, message.icsFilename)
  const apologyPath = path.join(outDir, 'refund.html')
  fs.writeFileSync(htmlPath, message.html)
  fs.writeFileSync(textPath, message.text)
  fs.writeFileSync(icsPath, message.ics)
  fs.writeFileSync(apologyPath, apology.html)
  console.log(JSON.stringify({
    html: htmlPath,
    text: textPath,
    ics: icsPath,
    apology: apologyPath,
    subject: message.subject,
    total: quote.totalCents,
    fee: quote.feeCents,
  }, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
