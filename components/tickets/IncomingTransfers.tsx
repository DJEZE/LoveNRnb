'use client'

import { useState } from 'react'

type Incoming = {
  id: string
  eventName: string
  ticketName: string
  fromEmail: string
}

export function IncomingTransfers({ transfers }: { transfers: Incoming[] }) {
  const [error, setError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  if (transfers.length === 0) return null

  async function accept(transferId: string) {
    setPendingId(transferId)
    setError(null)
    try {
      const response = await fetch('/api/tickets/transfer/accept', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ transferId }),
      })
      if (!response.ok) {
        setError('This transfer can\'t be accepted.')
        return
      }
      window.location.reload()
    } catch {
      setError('This transfer can\'t be accepted.')
    } finally {
      setPendingId(null)
    }
  }

  return (
    <div className="mb-8 space-y-3">
      <h2 className="font-display font-black uppercase text-2xl">Transfers waiting for you</h2>
      {transfers.map((transfer) => (
        <div key={transfer.id} className="border border-zinc-800 bg-zinc-900 px-5 py-4">
          <p className="font-body text-sm text-white">{transfer.ticketName}</p>
          <p className="font-body text-xs text-zinc-400 mt-1">{transfer.eventName} · from {transfer.fromEmail}</p>
          <button
            type="button"
            disabled={pendingId === transfer.id}
            onClick={() => accept(transfer.id)}
            className="mt-3 h-10 px-4 bg-white font-body text-xs font-semibold uppercase tracking-[0.12em] text-black disabled:opacity-50"
          >
            {pendingId === transfer.id ? 'Working…' : 'Accept'}
          </button>
        </div>
      ))}
      {error ? <p className="font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}
    </div>
  )
}
