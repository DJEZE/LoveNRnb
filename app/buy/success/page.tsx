import type { Metadata } from 'next'
import Link from 'next/link'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ConfigError } from '@/lib/tickets/config'
import { getPrisma } from '@/lib/tickets/db'
import { formatCents } from '@/lib/tickets/money'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'
import { loadSigningKeys, signTicketToken } from '@/lib/tickets/qr'
import { auth } from '@clerk/nextjs/server'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Order confirmed — LoveNRnB',
  robots: { index: false, follow: false },
}

const orderInclude = {
  tickets: {
    orderBy: { id: 'asc' as const },
    include: { ticketType: { select: { name: true } } },
  },
  event: { include: { venue: true } },
}

export default async function BuySuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string; payment_intent?: string }>
}) {
  try {
    const sp = await searchParams
    const sessionId = sp.session_id ?? ''
    const paymentIntentId = sp.payment_intent ?? ''
    const { userId } = await auth()
    const prisma = getPrisma()
    const order = /^cs_[A-Za-z0-9_]+$/.test(sessionId)
      ? await prisma.order.findUnique({ where: { stripeCheckoutSessionId: sessionId }, include: orderInclude })
      : /^pi_[A-Za-z0-9_]+$/.test(paymentIntentId)
        ? await prisma.order.findUnique({ where: { stripePaymentIntentId: paymentIntentId }, include: orderInclude })
        : null
    if (!order) return <Waiting />

    const keys = order.tickets.length > 0 ? loadSigningKeys() : null

    if (order.failureReason === 'sold_out_at_payment') {
      return (
        <>
          <Navigation />
          <main className="bg-black min-h-screen pt-20 text-white">
            {order.event.isSample && <SampleBanner />}
            <div className="container mx-auto px-6 py-16 max-w-xl">
              <h1 className="font-display font-black uppercase text-5xl mb-6">Sold out</h1>
              <p className="font-body text-white/80 mb-4">
                {order.totalCents === 0
                  ? 'Those tickets sold out before the order completed. No charge was made.'
                  : order.status === 'refunded'
                    ? `The seats sold out while your payment was confirming. ${formatCents(order.totalCents)} has been refunded to the same card.`
                    : 'The seats sold out while your payment was confirming. A refund is being issued to the same card — this typically takes 3–5 business days.'}
              </p>
              <p className="font-body text-xs text-white/40 mb-4">Order {order.publicNumber}</p>
              <Link href={`/e/${order.event.slug}`} className="font-body text-sm text-white/50 underline hover:text-white">
                ← Back to event
              </Link>
            </div>
          </main>
          <Footer />
        </>
      )
    }

    const dateLabel = formatChicagoDate(new Date(order.event.startsAt), {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
    })

    return (
      <>
        <Navigation />
        <main className="bg-black min-h-screen pt-20 text-white">
          {order.event.isSample && <SampleBanner />}
          <div className="container mx-auto px-6 py-16 max-w-xl">
            {/* Confirmation header */}
            <div className="mb-8 pb-8 border-b border-white/10">
              <div className="inline-flex items-center justify-center w-12 h-12 bg-[#CC0000] mb-4">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <h1 className="font-display font-black uppercase text-5xl mb-2">You&apos;re in</h1>
              <p className="font-body text-white/60 text-sm">Confirmation sent to {order.email}</p>
            </div>

            {/* Event summary */}
            <div className="mb-2 space-y-1 font-body text-sm">
              <p className="text-white font-medium text-lg">{order.event.name}</p>
              <p className="text-white/60">{dateLabel}</p>
              <p className="text-white/60">{order.event.venue.name} · {order.event.venue.city}, {order.event.venue.state}</p>
            </div>
            <p className="mb-8 font-body text-xs text-white/40">Order {order.publicNumber}</p>

            {/* Tickets */}
            <div className="space-y-3 mb-8">
              {order.tickets.map((ticket, i) => {
                const token = keys
                  ? signTicketToken({ tid: ticket.id, eid: ticket.eventId, v: ticket.tokenVersion, kid: keys.kid }, keys)
                  : null
                return (
                  <div key={ticket.id} className="border border-white/15 p-4 flex items-center justify-between">
                    <div>
                      <p className="font-body text-white text-sm">{ticket.ticketType.name}</p>
                      <p className="font-body text-xs text-white/50 mt-0.5">
                        {ticket.status === 'issued' ? `Ticket ${i + 1} of ${order.tickets.length}` : ticket.status}
                      </p>
                    </div>
                    {token && ticket.status === 'issued' && (
                      <Link
                        href={`/pass/${token}`}
                        className="font-body text-xs text-white border border-white/30 px-3 py-2 hover:bg-white hover:text-black transition-colors"
                      >
                        View pass →
                      </Link>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Total */}
            <div className="border-t border-white/10 pt-4 flex justify-between font-body text-sm">
              <span className="text-white/60">Total charged</span>
              <span className="text-white font-medium">{formatCents(order.totalCents)}</span>
            </div>

            {/* Guest sign-up prompt */}
            {!userId && (
              <div className="mt-8 border border-[#CC0000]/40 bg-[#CC0000]/10 rounded-2xl px-5 py-6">
                <p className="font-display font-black uppercase text-lg text-white mb-1">Save your tickets</p>
                <p className="font-body text-sm text-white/60 mb-4">
                  Create a free account with <strong className="text-white">{order.email}</strong> to access your digital tickets anytime — no need to search your inbox.
                </p>
                <Link
                  href={`/sign-up?email=${encodeURIComponent(order.email)}`}
                  className="inline-flex items-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-[#CC0000] hover:bg-red-700 transition-colors"
                >
                  Create account →
                </Link>
              </div>
            )}

            {/* Signed-in: link to account */}
            {userId && (
              <div className="mt-8 text-center">
                <Link
                  href="/account/tickets"
                  className="font-body text-xs uppercase tracking-[0.15em] text-white/50 hover:text-white transition-colors"
                >
                  View all your tickets →
                </Link>
              </div>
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
          <h1 className="font-display text-3xl mb-4">Checkout not configured</h1>
          <p className="font-body text-white/60">{error.message}</p>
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
        <div className="container mx-auto px-6 py-16 max-w-xl">
          <div className="inline-block w-12 h-1 bg-[#CC0000] mb-6" />
          <h1 className="font-display font-black uppercase text-5xl mb-4">Confirming</h1>
          <p className="font-body text-white/70 leading-relaxed">
            Tickets are issued once Stripe confirms the payment. This usually takes a few seconds.
            Refresh this page in a moment, or check the email you used at checkout.
          </p>
        </div>
      </main>
      <Footer />
    </>
  )
}
