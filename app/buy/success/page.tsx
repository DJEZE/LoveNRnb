import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { ReadyReturn } from '@/components/tickets/ReadyReturn'
import { ConfirmingNotice, UnauthorizedNotice } from '@/components/tickets/ReturnStates'
import { TicketReturnPoller } from '@/components/tickets/TicketReturnPoller'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { BuySuccessPurchase } from '@/components/meta/BuySuccessPurchase'
import { cookieExternalId } from '@/lib/meta/match'
import { loadPurchasePixel } from '@/lib/meta/purchase-pixel'
import { ConfigError } from '@/lib/tickets/config'
import { brevoSender } from '@/lib/tickets/email'
import { formatCents } from '@/lib/tickets/money'
import { liveTicketPayments, loadReturnTickets, resolveTicketReturn, type ReturnOrderView } from '@/lib/tickets/return-order'
import { currentReturnViewer } from '@/lib/tickets/return-viewer'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Order confirmed',
  robots: { index: false, follow: false },
}

export default async function BuySuccessPage({
  searchParams,
}: {
  searchParams: Promise<{
    session_id?: string
    payment_intent?: string
    payment_intent_client_secret?: string
  }>
}) {
  try {
    const sp = await searchParams
    const { userId, viewer } = await currentReturnViewer()
    const result = await resolveTicketReturn({
      paymentIntentId: sp.payment_intent,
      clientSecret: sp.payment_intent_client_secret,
      sessionId: sp.session_id,
    }, {
      payments: liveTicketPayments(),
      sender: brevoSender,
      viewer,
    })

    if (result.state === 'unauthorized') return <Shell><UnauthorizedNotice /></Shell>
    if (result.state === 'confirming') return <Shell><ConfirmingNotice /></Shell>
    if (result.state === 'processing') {
      return (
        <Shell>
          <TicketReturnPoller
            paymentIntentId={result.paymentIntentId}
            clientSecret={result.clientSecret}
            sessionId={result.sessionId}
          />
        </Shell>
      )
    }

    const view = await loadReturnTickets(result.orderId)
    if (!view) return <Shell><ConfirmingNotice /></Shell>
    if (view.failureReason === 'sold_out_at_payment') {
      return <Shell sample={view.isSample}><SoldOut view={view} /></Shell>
    }
    const purchase = view.isSample ? null : await loadPurchasePixel(result.orderId, cookieExternalId(await cookies())).catch(() => null)
    return (
      <Shell sample={view.isSample}>
        <ReadyReturn view={view} signedIn={Boolean(userId)} />
        {purchase ? <BuySuccessPurchase purchase={purchase} paymentIntentId={purchase.paymentIntentId} externalId={purchase.externalId} /> : null}
      </Shell>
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

function Shell({ sample, children }: { sample?: boolean; children: ReactNode }) {
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20 text-white">
        {sample ? <SampleBanner /> : null}
        <div className="container mx-auto px-6 py-16 max-w-xl">
          {children}
        </div>
      </main>
      <Footer />
    </>
  )
}

function SoldOut({ view }: { view: ReturnOrderView }) {
  return (
    <>
      <h1 className="font-display font-black uppercase text-5xl mb-6">Sold out</h1>
      <p className="font-body text-white/80 mb-4">
        {view.totalCents === 0
          ? 'Those tickets sold out before the order completed. No charge was made.'
          : view.status === 'refunded'
            ? `The seats sold out while your payment was confirming. ${formatCents(view.totalCents)} has been refunded to the same card.`
            : 'The seats sold out while your payment was confirming. A refund is being issued to the same card — this typically takes 3–5 business days.'}
      </p>
      <p className="font-body text-xs text-white/40 mb-4">Order {view.publicNumber}</p>
      <Link href={`/e/${view.eventSlug}`} className="font-body text-sm text-white/50 underline hover:text-white">
        ← Back to event
      </Link>
    </>
  )
}
