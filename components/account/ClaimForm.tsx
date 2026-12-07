'use client'

import { useState } from 'react'

export function ClaimForm() {
  const [orderNumber, setOrderNumber] = useState('')
  const [code, setCode] = useState('')
  const [needCode, setNeedCode] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    setMessage(null)
    try {
      const response = await fetch('/api/customer/claim', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orderNumber,
          ...(needCode ? { code } : {}),
        }),
      })
      const data = await response.json().catch(() => ({})) as { status?: string; error?: string }
      if (!response.ok) {
        setError(data.error ?? 'We could not claim that order.')
        return
      }
      if (data.status === 'code_sent') {
        setNeedCode(true)
        setMessage('We emailed a code to the address on that order. Enter it below.')
        return
      }
      if (data.status === 'already_yours') {
        setMessage('That order is already on this account.')
        return
      }
      setNeedCode(false)
      setMessage('Those tickets are now on this account.')
    } catch {
      setError('We could not claim that order.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 max-w-lg">
      <div className="space-y-1">
        <label className="block font-body text-xs text-zinc-400" htmlFor="order-number">Order number</label>
        <input
          id="order-number"
          value={orderNumber}
          onChange={(event) => setOrderNumber(event.target.value)}
          autoComplete="off"
          required
          className="h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white"
        />
      </div>
      {needCode ? (
        <div className="space-y-1">
          <label className="block font-body text-xs text-zinc-400" htmlFor="claim-code">Code from the email</label>
          <input
            id="claim-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            required
            className="h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white"
          />
        </div>
      ) : null}
      {error ? <p className="font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}
      {message ? <p className="font-body text-sm text-zinc-300" role="status">{message}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="h-11 w-full bg-white font-body text-sm font-semibold text-black disabled:opacity-50"
      >
        {pending ? 'Working…' : needCode ? 'Confirm code' : 'Find my order'}
      </button>
    </form>
  )
}
