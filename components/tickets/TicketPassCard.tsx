import React from 'react'

/**
 * The door pass: event, date, ticket type, QR, and wallet links.
 * The pass page and the checkout return page both render this.
 */
export function TicketPassCard({
  eventName,
  dateLabel,
  doorsLabel,
  venueName,
  holderName,
  ticketTypeName,
  orderNumber,
  qrSvg,
  walletUrl,
}: {
  eventName: string
  dateLabel: string
  doorsLabel: string
  venueName: string
  holderName: string
  ticketTypeName: string
  orderNumber: string
  qrSvg: string | null
  walletUrl: string | null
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
            <span className="text-white/50 font-body">Doors</span>
            <span className="text-white font-body">{doorsLabel}</span>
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
        {walletUrl ? (
          <a
            href={walletUrl}
            className="flex items-center justify-center gap-2 w-full border border-white/20 py-3 font-body text-sm text-white hover:bg-white/5 transition-colors"
          >
            Add to Google Wallet
          </a>
        ) : null}
        <p className="text-center font-body text-xs text-white/30">Apple Wallet coming soon</p>
      </div>
    </div>
  )
}
