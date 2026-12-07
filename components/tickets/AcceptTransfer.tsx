'use client'

import { useState } from 'react'

export function AcceptTransfer({ token }: { token: string }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function accept(body: { token?: string; email?: string; code?: string }) {
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/tickets/transfer/accept', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await response.json().catch(() => ({})) as { message?: string }
      if (!response.ok) {
        setError(data.message ?? 'This transfer can\'t be accepted.')
        return
      }
      window.location.href = '/find-tickets'
    } catch {
      setError('This transfer can\'t be accepted.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-6">
      {token ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => accept({ token })}
          className="h-11 w-full bg-white font-body text-sm font-semibold text-black disabled:opacity-50"
        >
          {pending ? 'Working…' : 'Accept ticket'}
        </button>
      ) : null}
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void accept({ email, code })
        }}
      >
        <p className="font-body text-sm text-zinc-400">Or sign in with the recipient email, or enter the code from that email.</p>
        <div className="space-y-1">
          <label className="block font-body text-xs text-zinc-400" htmlFor="accept-email">Recipient email</label>
          <input
            id="accept-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white"
          />
        </div>
        <div className="space-y-1">
          <label className="block font-body text-xs text-zinc-400" htmlFor="accept-code">Code</label>
          <input
            id="accept-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white"
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className="h-11 w-full border border-white/30 font-body text-sm text-white disabled:opacity-50"
        >
          Accept with code
        </button>
      </form>
      {error ? <p className="font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}
    </div>
  )
}
