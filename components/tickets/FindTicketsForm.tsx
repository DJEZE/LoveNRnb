'use client'

import { useState } from 'react'
import { INVALID_ACCESS_MESSAGE, LOOKUP_MESSAGE } from '@/lib/tickets/access-messages'

export function FindTicketsForm({ initialMessage }: { initialMessage?: string | null }) {
  const [email, setEmail] = useState('')
  const [orderNumber, setOrderNumber] = useState('')
  const [code, setCode] = useState('')
  const [message, setMessage] = useState<string | null>(initialMessage ?? null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    setMessage(null)
    try {
      if (code.trim()) {
        const response = await fetch('/api/tickets/lookup/verify', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, code }),
        })
        if (!response.ok) {
          setError(INVALID_ACCESS_MESSAGE)
          return
        }
        window.location.href = '/find-tickets'
        return
      }
      const response = await fetch('/api/tickets/lookup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, orderNumber }),
      })
      const data = await response.json().catch(() => ({})) as { message?: string }
      setMessage(data.message ?? LOOKUP_MESSAGE)
    } catch {
      setMessage(LOOKUP_MESSAGE)
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 max-w-lg">
      <div className="space-y-1">
        <label className="block font-body text-xs text-zinc-400" htmlFor="ticket-email">Email on the order</label>
        <input
          id="ticket-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white"
        />
      </div>
      <div className="space-y-1">
        <label className="block font-body text-xs text-zinc-400" htmlFor="ticket-order">Order number (optional)</label>
        <input
          id="ticket-order"
          value={orderNumber}
          onChange={(event) => setOrderNumber(event.target.value)}
          autoComplete="off"
          className="h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white"
        />
      </div>
      <div className="space-y-1">
        <label className="block font-body text-xs text-zinc-400" htmlFor="ticket-code">Code from the email (optional)</label>
        <input
          id="ticket-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          className="h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white"
        />
      </div>
      {error ? <p className="font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}
      {message ? <p className="font-body text-sm text-zinc-300" role="status">{message}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="h-11 w-full bg-white font-body text-sm font-semibold text-black disabled:opacity-50"
      >
        {pending ? 'Working…' : code.trim() ? 'Verify code' : 'Email me a link'}
      </button>
    </form>
  )
}
