import React from 'react'

/**
 * The door pass: event, date, ticket type, QR, and wallet links.
 * The pass page and the checkout return page both render this.
 */
export function TicketPassCard({
  eventName,
  dateLabel,
  venueName,
  holderName,
  ticketTypeName,
  orderNumber,
  qrSvg,
  walletUrl,
  applePassUrl,
}: {
  eventName: string
  dateLabel: string
  venueName: string
  holderName: string
  ticketTypeName: string
  orderNumber: string
  qrSvg: string | null
  walletUrl: string | null
  applePassUrl?: string | null
}) {
  return (
    <div>
      <div className="border border-white/15 overflow-hidden">
        <div className="bg-[#CC0000] px-5 py-4">
          <p className="font-body text-xs uppercase tracking-[0.2em] text-white/70 mb-0.5">LoveNRnB</p>
          <p className="font-display font-black uppercase text-white text-xl leading-tight">{eventName}</p>
        </div>

        {qrSvg ? (
          <div className="bg-white p-6 flex items-center justify-center">
            <div
              className="w-full max-w-[220px]"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          </div>
        ) : null}

        <div className="px-5 py-5 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-white/50 font-body">Holder</span>
            <span className="text-white font-body">{holderName}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-white/50 font-body">Ticket</span>
            <span className="text-white font-body">{ticketTypeName}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-white/50 font-body">Date</span>
            <span className="text-white font-body">{dateLabel}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-white/50 font-body">Venue</span>
            <span className="text-white font-body text-right">{venueName}</span>
          </div>
          <div className="pt-1 border-t border-white/10 flex justify-between text-xs">
            <span className="text-white/40 font-body">Order</span>
            <span className="text-white/60 font-body font-mono">{orderNumber}</span>
          </div>
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {applePassUrl ? (
          <a
            href={applePassUrl}
            className="flex items-center justify-center gap-2 w-full bg-black border border-white/30 py-3 font-body text-sm text-white hover:bg-white/10 transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
            </svg>
            Add to Apple Wallet
          </a>
        ) : null}
        {walletUrl ? (
          <a
            href={walletUrl}
            className="flex items-center justify-center gap-2 w-full border border-white/20 py-3 font-body text-sm text-white hover:bg-white/5 transition-colors"
          >
            Add to Google Wallet
          </a>
        ) : null}
      </div>
    </div>
  )
}
