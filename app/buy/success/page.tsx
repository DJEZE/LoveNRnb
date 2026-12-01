import type { Metadata } from 'next'
import Link from 'next/link'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ConfigError } from '@/lib/tickets/config'
import { getPrisma } from '@/lib/tickets/db'
import { formatCents } from '@/lib/tickets/money'
import { loadSigningKeys, signTicketToken } from '@/lib/tickets/qr'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Tickets',
  robots: { index: false, follow: false },
}

export default async function BuySuccessPage({
  searchParams,
}: {
  searchParams: { session_id?: string }
}) {
  try {
    const sessionId = searchParams.session_id ?? ''
    if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
      return <Waiting />
    }
    const order = await getPrisma().order.findUnique({
      where: { stripeCheckoutSessionId: sessionId },
      include: {
        tickets: { orderBy: { id: 'asc' }, include: { ticketType: true } },
        event: true,
      },
    })
    if (!order) return <Waiting />

    const keys = order.tickets.length > 0 ? loadSigningKeys() : null
    return (
      <>
        <Navigation />
        <main className="bg-black min-h-screen pt-20 text-white">
          {order.event.isSample && <SampleBanner />}
          <div className="container mx-auto px-6 py-12 max-w-3xl">
            {order.failureReason === 'sold_out_at_payment' ? (
              <>
                <h1 className="font-display uppercase text-5xl mb-4">Payment refunded</h1>
                <p className="font-body mb-4">
                  Order {order.publicNumber}. The seats sold out while the payment was confirming.
                  {order.status === 'refunded'
                    ? ` ${formatCents(order.totalCents)} is being refunded to the same card.`
                    : ' The refund is still being sent to the card.'}
                </p>
              </>
            ) : (
              <>
                <h1 className="font-display uppercase text-5xl mb-4">You&apos;re in</h1>
                <p className="font-body text-lg mb-2">Order {order.publicNumber}</p>
                <p className="font-body text-sm mb-6">
                  {order.event.name}. Paid {formatCents(order.totalCents)} all-in. This page did not create the tickets. Stripe&apos;s webhook did.
                </p>
                <ul className="space-y-3">
                  {order.tickets.map((ticket, index) => {
                    const token = keys
                      ? signTicketToken({
                        tid: ticket.id,
                        eid: ticket.eventId,
                        v: ticket.tokenVersion,
                        kid: keys.kid,
                      }, keys)
                      : null
                    return (
                      <li key={ticket.id} className="font-body text-sm">
                        {index + 1}. {ticket.ticketType.name}
                        {ticket.status !== 'issued' ? ` · ${ticket.status}` : ''}
                        {token && ticket.status === 'issued' && (
                          <>
                            {' · '}
                            <Link href={`/pass/${token}`} className="underline">View QR</Link>
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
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

function Waiting() {
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20 text-white">
        <div className="container mx-auto px-6 py-12 max-w-3xl">
          <h1 className="font-display uppercase text-5xl mb-4">Confirming payment</h1>
          <p className="font-body">
            Tickets are issued when Stripe tells our server the payment succeeded. This page does not create them. Refresh in a moment, or check the email you used at checkout.
          </p>
        </div>
      </main>
      <Footer />
    </>
  )
}
