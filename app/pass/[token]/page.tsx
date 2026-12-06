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
import { EVENT_TIME_ZONE, formatChicagoDate } from '@/lib/tickets/zoned-time'
import { googleWalletSaveUrl } from '@/lib/tickets/wallet'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Your ticket — LoveNRnB',
  robots: { index: false, follow: false },
}

export default async function PassPage({ params }: { params: Promise<{ token: string }> }) {
  try {
    const { token: rawToken } = await params
    const token = decodeURIComponent(rawToken)
    const decision = await decideEntry(token)
    if (!decision.ok && !('ticketId' in decision)) notFound()

    const ticket = await getPrisma().ticket.findUnique({
      where: { id: decision.ticketId },
      include: {
        event: { include: { venue: true } },
        order: { select: { publicNumber: true, totalCents: true } },
        ticketType: { select: { name: true, admits: true } },
      },
    })
    if (!ticket) notFound()

    if (!decision.ok) return <InvalidPass ticket={ticket} reason={decision.reason} />

    const svg = await QRCode.toString(token, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
    if (/<script/i.test(svg)) notFound()

    const wallet = await googleWalletSaveUrl({
      publicNumber: ticket.order.publicNumber,
      email: ticket.ownerEmail,
      event: ticket.event,
      tickets: [ticket],
    }, [ticket])

    const dateLabel = formatChicagoDate(new Date(ticket.event.startsAt), {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    })

    return (
      <>
        <Navigation />
        <main className="bg-black min-h-screen pt-20 text-white">
          {ticket.event.isSample && <SampleBanner />}
          <div className="container mx-auto px-6 py-12 max-w-sm">
            {/* Pass card */}
            <div className="border border-white/15 overflow-hidden">
              {/* Header strip */}
              <div className="bg-[#CC0000] px-5 py-4">
                <p className="font-body text-xs uppercase tracking-[0.2em] text-white/70 mb-0.5">LoveNRnB</p>
                <p className="font-display font-black uppercase text-white text-xl leading-tight">{ticket.event.name}</p>
              </div>

              {/* QR */}
              <div className="bg-white p-6 flex items-center justify-center">
                <div
                  className="w-full max-w-[220px]"
                  dangerouslySetInnerHTML={{ __html: svg }}
                />
              </div>

              {/* Details */}
              <div className="px-5 py-5 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-white/50 font-body">Holder</span>
                  <span className="text-white font-body">{ticket.ownerName}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-white/50 font-body">Ticket</span>
                  <span className="text-white font-body">{ticket.ticketType.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-white/50 font-body">Date</span>
                  <span className="text-white font-body">{dateLabel}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-white/50 font-body">Doors</span>
                  <span className="text-white font-body">{formatWhen(ticket.event.doorsAt, EVENT_TIME_ZONE)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-white/50 font-body">Venue</span>
                  <span className="text-white font-body text-right">{ticket.event.venue.name}</span>
                </div>
                <div className="pt-1 border-t border-white/10 flex justify-between text-xs">
                  <span className="text-white/40 font-body">Order</span>
                  <span className="text-white/60 font-body font-mono">{ticket.order.publicNumber}</span>
                </div>
              </div>
            </div>

            {/* Wallet links */}
            <div className="mt-6 space-y-3">
              {wallet && (
                <a
                  href={wallet}
                  className="flex items-center justify-center gap-2 w-full border border-white/20 py-3 font-body text-sm text-white hover:bg-white/5 transition-colors"
                >
                  Add to Google Wallet
                </a>
              )}
              <p className="text-center font-body text-xs text-white/30">Apple Wallet coming soon</p>
            </div>

            <p className="mt-8 font-body text-xs text-white/30 text-center">
              Need help? Email{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="underline hover:text-white/60">{SUPPORT_EMAIL}</a>
            </p>
          </div>
        </main>
        <Footer />
      </>
    )
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(JSON.stringify({
        level: 'error',
        msg: 'ticket_pass_unavailable',
        error: error.message,
      }))
      return (
        <main className="bg-black min-h-screen text-white p-8">
          <h1 className="font-display text-3xl mb-4">Ticket checkout is not configured</h1>
          <p className="font-body text-white/60">{error.message}</p>
        </main>
      )
    }
    throw error
  }
}

function InvalidPass({
  ticket,
  reason,
}: {
  ticket: { order: { publicNumber: string }; event: { name: string; isSample: boolean }; ticketType: { name: string } }
  reason: string
}) {
  const statusMap: Record<string, { label: string; color: string }> = {
    refunded: { label: 'Ticket refunded', color: 'bg-zinc-700' },
    void: { label: 'Ticket voided', color: 'bg-zinc-700' },
    checked_in: { label: 'Already scanned', color: 'bg-amber-700' },
  }
  const { label, color } = statusMap[reason] ?? { label: 'Invalid ticket', color: 'bg-red-800' }

  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-20 text-white">
        {ticket.event.isSample && <SampleBanner />}
        <div className="container mx-auto px-6 py-12 max-w-sm">
          <div className="border border-white/15 overflow-hidden">
            <div className={`${color} px-5 py-4`}>
              <p className="font-body text-xs uppercase tracking-[0.2em] text-white/70 mb-0.5">LoveNRnB</p>
              <p className="font-display font-black uppercase text-white text-xl">{ticket.event.name}</p>
            </div>
            <div className="px-5 py-6">
              <p role="status" className="font-body text-white font-medium mb-1">{label}</p>
              <p className="font-body text-xs text-white/50">{ticket.ticketType.name} · Order {ticket.order.publicNumber}</p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
