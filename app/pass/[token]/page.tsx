import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { SampleBanner } from '@/components/tickets/SampleBanner'
import { ConfigError, SUPPORT_EMAIL } from '@/lib/tickets/config'
import { decideEntry } from '@/lib/tickets/entry'
import { getPrisma } from '@/lib/tickets/db'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'
import { TicketPassCard } from '@/components/tickets/TicketPassCard'
import { googleWalletSaveUrl } from '@/lib/tickets/wallet'
import { applePassConfigured, buildApplePassToken } from '@/lib/tickets/apple-pass'
import { siteOrigin } from '@/lib/tickets/config'
import { entryLabelsForTickets, withEntryLabel } from '@/lib/tickets/type-scan-window'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Your ticket',
  robots: { index: false, follow: false },
  // The address holds the ticket's secret, so it is never repeated in the page's tags.
  alternates: null,
  openGraph: null,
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

    const appleToken = buildApplePassToken(ticket)
    const applePassUrl = appleToken && applePassConfigured()
      ? `${siteOrigin()}/api/tickets/apple-pass/${encodeURIComponent(appleToken)}`
      : null

    const entry = (await entryLabelsForTickets(getPrisma(), [ticket.id], ticket.event.venue?.timezone)).get(ticket.id)
    const dateLabel = formatChicagoDate(new Date(ticket.event.startsAt), {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    })

    return (
      <>
        <Navigation />
        <main className="bg-black min-h-screen pt-20 text-white">
          {ticket.event.isSample && <SampleBanner />}
          <div className="container mx-auto px-6 py-12 max-w-sm">
            <TicketPassCard
              eventName={ticket.event.name}
              dateLabel={dateLabel}
              venueName={ticket.event.venue.name}
              holderName={ticket.ownerName}
              ticketTypeName={withEntryLabel(ticket.ticketType.name, entry)}
              orderNumber={ticket.order.publicNumber}
              qrSvg={svg}
              walletUrl={wallet}
              applePassUrl={applePassUrl}
            />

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
    transferred: { label: 'Ticket transferred', color: 'bg-zinc-700' },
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
