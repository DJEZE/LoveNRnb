'use client'

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { DoorScanner } from '@/components/scan/DoorScanner'

export default function TokenScanPage() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [tokenInput, setTokenInput] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)

  useEffect(() => {
    async function init() {
      const hash = window.location.hash
      if (hash.startsWith('#token=')) {
        const token = decodeURIComponent(hash.slice(7))
        const res = await fetch('/api/scanner-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })
        window.history.replaceState(null, '', '/scan')
        if (res.ok) {
          setAuthed(true)
          return
        }
      }
      const probe = await fetch('/api/tickets/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: '' }),
      }).catch(() => null)
      setAuthed(probe !== null && probe.status !== 401)
    }
    void init()
  }, [])

  async function handleLogin(event: FormEvent) {
    event.preventDefault()
    setLoginLoading(true)
    setLoginError('')
    const res = await fetch('/api/scanner-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenInput.trim() }),
    })
    if (res.ok) setAuthed(true)
    else setLoginError('Invalid token. Ask the event organizer for a valid scanner link.')
    setLoginLoading(false)
  }

  if (authed === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-white" />
      </div>
    )
  }

  if (!authed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-white">
        <div className="w-full max-w-sm">
          <p className="mb-2 text-center text-sm font-black uppercase tracking-widest text-[#CC0000]">LoveNRnB</p>
          <h1 className="text-center text-2xl font-bold">Door Scanner</h1>
          <p className="mt-1 text-center text-sm text-zinc-400">Enter your scanner token to continue</p>
          <form onSubmit={handleLogin} className="mt-8 flex flex-col gap-3">
            <input
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
              placeholder="Paste scanner token"
              className="w-full border border-zinc-700 bg-zinc-900 px-4 py-4 text-sm text-white"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
            />
            {loginError ? <p className="text-xs text-red-400">{loginError}</p> : null}
            <button
              type="submit"
              disabled={loginLoading || !tokenInput.trim()}
              className="h-14 bg-white text-sm font-bold text-black disabled:opacity-40"
            >
              {loginLoading ? 'Verifying…' : 'Open scanner'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  return <DoorScanner title="LoveNRnB · Door Scanner" />
}
