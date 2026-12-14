'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { TransferTicket } from '@/components/tickets/TransferTicket'

type Ticket = {
  id: string
  orderPublicNumber: string
  ticketTypeName: string
  admits: number
  checkedIn?: boolean
  signedToken: string | null
  pendingTransfer?: boolean
  applePassUrl?: string | null
}

function QrCode({ token, size }: { token: string; size: number }) {
  const [svg, setSvg] = useState<string | null>(null)

  useEffect(() => {
    import('qrcode').then((QRCode) =>
      QRCode.toString(token, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
        .then(setSvg)
        .catch(() => setSvg(null))
    )
  }, [token])

  if (!svg) return <div style={{ width: size, height: size }} className="bg-zinc-100 animate-pulse" />
  return <div style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />
}

export function TicketCard({ ticket }: { ticket: Ticket }) {
  const [showQr, setShowQr] = useState(false)

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between">
        <div>
          <p className="font-body text-xs uppercase tracking-[0.15em] text-zinc-500 mb-0.5">{ticket.ticketTypeName}</p>
          <p className="font-body text-sm text-white font-medium">
            Order <span className="font-mono text-zinc-300">{ticket.orderPublicNumber}</span>
          </p>
          {ticket.admits > 1 && (
            <p className="font-body text-xs text-zinc-500 mt-0.5">Admits {ticket.admits}</p>
          )}
          {ticket.checkedIn ? (
            <p className="font-body text-xs text-zinc-300 mt-0.5">Checked in</p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {ticket.signedToken && (
            <button
              type="button"
              onClick={() => setShowQr(!showQr)}
              className={`h-9 px-3 font-body text-xs uppercase tracking-[0.12em] border transition-colors ${
                showQr
                  ? 'bg-white text-black border-white'
                  : 'text-white/70 border-white/20 hover:text-white hover:border-white/50'
              }`}
            >
              {showQr ? 'Hide QR' : 'QR Code'}
            </button>
          )}
          {ticket.signedToken && (
            <Link
              href={`/pass/${ticket.signedToken}`}
              className="h-9 px-3 font-body text-xs uppercase tracking-[0.12em] bg-[#CC0000] text-white hover:bg-red-700 transition-colors flex items-center"
            >
              Pass →
            </Link>
          )}
        </div>
      </div>

      {showQr && ticket.signedToken && (
        <div className="border-t border-zinc-800 bg-white p-6 flex justify-center">
          <QrCode token={ticket.signedToken} size={200} />
        </div>
      )}
      {ticket.applePassUrl && (
        <div className="border-t border-zinc-800 px-5 py-3">
          <a
            href={ticket.applePassUrl}
            className="flex items-center gap-2 font-body text-xs uppercase tracking-[0.12em] text-white/60 hover:text-white transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
            </svg>
            Add to Apple Wallet
          </a>
        </div>
      )}
      {!ticket.checkedIn && (
        <div className="border-t border-zinc-800 px-5 py-4">
          <TransferTicket ticketId={ticket.id} pending={ticket.pendingTransfer === true} />
        </div>
      )}
    </div>
  )
}
