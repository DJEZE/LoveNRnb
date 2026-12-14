import React from 'react'
import Link from 'next/link'
import { formatCents } from '@/lib/tickets/money'
import type { ReturnOrderView } from '@/lib/tickets/return-order'
import { TicketPassCard } from './TicketPassCard'

export function ReadyReturn({ view, signedIn }: { view: ReturnOrderView; signedIn: boolean }) {
  return (
    <>
      <div className="mb-8 pb-8 border-b border-white/10">
        <div className="inline-flex items-center justify-center w-12 h-12 bg-[#CC0000] mb-4">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h1 className="font-display font-black uppercase text-5xl mb-2">You&apos;re in</h1>
        <p className="font-body text-white/60 text-sm">Confirmation sent to {view.email}</p>
      </div>

      <div className="mb-2 space-y-1 font-body text-sm">
        <p className="text-white font-medium text-lg">{view.eventName}</p>
        <p className="text-white/60">{view.summaryDate}</p>
        <p className="text-white/60">{view.venueLine}</p>
      </div>
      <p className="mb-8 font-body text-xs text-white/40">Order {view.publicNumber}</p>

      <div className="space-y-8 mb-8">
        {view.tickets.map((ticket) => (
          <div key={ticket.id} className="max-w-sm">
            <TicketPassCard
              eventName={ticket.eventName}
              dateLabel={ticket.dateLabel}
              venueName={ticket.venueName}
              holderName={ticket.holderName}
              ticketTypeName={ticket.ticketTypeName}
              orderNumber={ticket.orderNumber}
              qrSvg={ticket.qrSvg}
              walletUrl={ticket.walletUrl}
              applePassUrl={ticket.applePassUrl}
            />
          </div>
        ))}
      </div>

      <div className="border-t border-white/10 pt-4 flex justify-between font-body text-sm">
        <span className="text-white/60">Total charged</span>
        <span className="text-white font-medium">{formatCents(view.totalCents)}</span>
      </div>

      {!signedIn ? (
        <div className="mt-8 border border-[#CC0000]/40 bg-[#CC0000]/10 rounded-2xl px-5 py-6">
          <p className="font-display font-black uppercase text-lg text-white mb-1">Save your tickets</p>
          <p className="font-body text-sm text-white/60 mb-4">
            Create a free account with <strong className="text-white">{view.email}</strong> to access your digital tickets anytime — no need to search your inbox.
          </p>
          <Link
            href={`/sign-up?email=${encodeURIComponent(view.email)}`}
            className="inline-flex items-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-[#CC0000] hover:bg-red-700 transition-colors"
          >
            Create account →
          </Link>
        </div>
      ) : (
        <div className="mt-8 text-center">
          <Link
            href="/account/tickets"
            className="font-body text-xs uppercase tracking-[0.15em] text-white/50 hover:text-white transition-colors"
          >
            View all your tickets →
          </Link>
        </div>
      )}
    </>
  )
}
