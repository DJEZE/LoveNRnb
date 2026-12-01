import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ConfigError, SUPPORT_EMAIL } from '@/lib/tickets/config'
import { decideEntry } from '@/lib/tickets/entry'
import { getPrisma } from '@/lib/tickets/db'
import { formatWhen } from '@/lib/tickets/money'
import { googleWalletSaveUrl } from '@/lib/tickets/wallet'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Ticket',
  robots: { index: false, follow: false },
}

export default async function PassPage({ params }: { params: { token: string } }) {
  try {
    const token = decodeURIComponent(params.token)
    const decision = await decideEntry(token)
    if (!decision.ok && !('ticketId' in decision)) notFound()
    const ticket = await getPrisma().ticket.findUnique({
      where: { id: decision.ticketId },
      include: { event: { include: { venue: true } }, order: true, ticketType: true },
    })
    if (!ticket) notFound()
    if (!decision.ok) return <Invalid ticket={ticket} reason={decision.reason} />

    const svg = await QRCode.toString(token, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
    if (/<script/i.test(svg)) notFound()
    const wallet = await googleWalletSaveUrl({
      publicNumber: ticket.order.publicNumber,
      email: ticket.ownerEmail,
      event: ticket.event,
      tickets: [ticket],
    }, [ticket])

    return (
      <>
        <Navigation />
        <main className="bg-black min-h-screen pt-20 text-white">
          {ticket.event.isSample && <SampleBanner />}
          <div className="container mx-auto px-6 py-12 max-w-xl">
            <p className="font-body text-sm mb-2">Order {ticket.order.publicNumber}</p>
            <h1 className="font-display uppercase text-4xl mb-3">{ticket.event.name}</h1>
            <p className="font-body text-sm mb-1">{ticket.ticketType.name} · {ticket.ownerName}</p>
            <p className="font-body text-sm mb-1">{ticket.event.venue.name}</p>
            <p className="font-body text-sm mb-6">Doors {formatWhen(ticket.event.doorsAt, ticket.event.venue.timezone)}</p>
            <div className="bg-white p-4 inline-block" dangerouslySetInnerHTML={{ __html: svg }} />
            <p className="font-body text-sm mt-6">
              {wallet ? <a className="underline" href={wallet}>Add to Google Wallet</a> : 'Google Wallet pass coming soon.'}
            </p>
            <p className="font-body text-sm mt-2">Apple Wallet is not available in this preview.</p>
            <p className="font-body text-sm mt-4">Transfers are not open yet. Email {SUPPORT_EMAIL} if you need help.</p>
          </div>
        </main>
        <Footer />
      </>
    )
  } catch (error) {
    if (error instanceof ConfigError) {
      return (
        <main className="bg-black min-h-screen text-white p-8">
          <h1 className="font-display text-3xl mb-4">Ticket checkout is not configured</h1>
          <p className="font-body">{error.message}</p>
        </main>
      )
    }
    throw error
  }
}

function Invalid({
  ticket,
  reason,
}: {
  ticket: { order: { publicNumber: string }; event: { name: string; isSample: boolean } }
  reason: string
}) {
  const label = reason === 'refunded' || reason === 'void'
    ? 'This ticket is not valid for entry.'
    : reason === 'checked_in'
      ? 'This ticket was already used.'
      : 'This ticket is not valid for entry.'
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20 text-white">
        {ticket.event.isSample && <SampleBanner />}
        <div className="container mx-auto px-6 py-12 max-w-xl">
          <p className="font-body text-sm mb-2">Order {ticket.order.publicNumber}</p>
          <h1 className="font-display uppercase text-4xl mb-4">{ticket.event.name}</h1>
          <p role="status" className="font-body">{label}</p>
        </div>
      </main>
      <Footer />
    </>
  )
}
