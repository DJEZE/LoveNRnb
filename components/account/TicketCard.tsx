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
      {!ticket.checkedIn && (
        <div className="border-t border-zinc-800 px-5 py-4">
          <TransferTicket ticketId={ticket.id} pending={ticket.pendingTransfer === true} />
        </div>
      )}
    </div>
  )
}
