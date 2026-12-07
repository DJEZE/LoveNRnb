'use client'

import { useState } from 'react'

export function TransferTicket({ ticketId, pending }: { ticketId: string; pending: boolean }) {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)

  async function start(event: React.FormEvent) {
    event.preventDefault()
    setWorking(true)
    setError(null)
    setMessage(null)
    try {
      const response = await fetch('/api/tickets/transfer', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ticketId, toEmail: email }),
      })
      const data = await response.json().catch(() => ({})) as { message?: string }
      if (!response.ok) {
        setError(data.message ?? 'This ticket can\'t be transferred.')
        return
      }
      setMessage(data.message ?? 'We emailed them a link to accept the transfer.')
    } catch {
      setError('This ticket can\'t be transferred.')
    } finally {
      setWorking(false)
    }
  }

  async function cancel() {
    setWorking(true)
    setError(null)
    setMessage(null)
    try {
      const response = await fetch('/api/tickets/transfer/cancel', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ticketId }),
      })
      const data = await response.json().catch(() => ({})) as { message?: string }
      if (!response.ok) {
        setError(data.message ?? 'This transfer can\'t be cancelled.')
        return
      }
      setMessage(data.message ?? 'The transfer was cancelled.')
    } catch {
      setError('This transfer can\'t be cancelled.')
    } finally {
      setWorking(false)
    }
  }

  return (
    <form onSubmit={start} className="space-y-3">
      <p className="font-body text-xs uppercase tracking-[0.15em] text-zinc-500">Transfer</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor={`transfer-${ticketId}`}>Recipient email</label>
        <input
          id={`transfer-${ticketId}`}
          type="email"
          required
          autoComplete="off"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Recipient email"
          className="h-10 min-w-0 flex-1 border border-zinc-700 bg-zinc-950 px-3 font-body text-sm text-white"
        />
        <button
          type="submit"
          disabled={working}
          className="h-10 px-4 font-body text-xs uppercase tracking-[0.12em] text-white border border-white/30 hover:bg-white hover:text-black disabled:opacity-50"
        >
          {working ? 'Working…' : 'Send'}
        </button>
        {pending ? (
          <button
            type="button"
            disabled={working}
            onClick={cancel}
            className="h-10 px-4 font-body text-xs uppercase tracking-[0.12em] text-zinc-300 border border-zinc-700 disabled:opacity-50"
          >
            Cancel
          </button>
        ) : null}
      </div>
      {error ? <p className="font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}
      {message ? <p className="font-body text-sm text-zinc-300" role="status">{message}</p> : null}
    </form>
  )
}
