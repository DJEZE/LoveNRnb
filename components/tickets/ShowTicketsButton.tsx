'use client'

import { useState } from 'react'
import { INVALID_ACCESS_MESSAGE } from '@/lib/tickets/access-messages'

export function ShowTicketsButton({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function show() {
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/tickets/lookup/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      if (!response.ok) {
        setError(INVALID_ACCESS_MESSAGE)
        return
      }
      window.location.href = '/find-tickets'
    } catch {
      setError(INVALID_ACCESS_MESSAGE)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={show}
        disabled={pending}
        className="h-11 w-full bg-white font-body text-sm font-semibold text-black disabled:opacity-50"
      >
        {pending ? 'Working…' : 'Show my tickets'}
      </button>
      {error ? <p className="font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}
    </div>
  )
}
