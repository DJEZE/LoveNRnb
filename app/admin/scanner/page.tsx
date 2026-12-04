'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

type TokenRow = { id: string; label: string; isActive: boolean; createdAt: string }
type NewToken = { id: string; token: string; label: string } | null

export default function ScannerPage() {
  const [tokens, setTokens] = useState<TokenRow[]>([])
  const [loading, setLoading] = useState(true)
  const [label, setLabel] = useState('')
  const [creating, setCreating] = useState(false)
  const [newToken, setNewToken] = useState<NewToken>(null)
  const [copied, setCopied] = useState(false)

  async function load() {
    const res = await fetch('/api/admin/scanner-token')
    if (res.ok) {
      const data = await res.json() as { tokens: TokenRow[] }
      setTokens(data.tokens)
    }
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  async function create() {
    setCreating(true)
    const res = await fetch('/api/admin/scanner-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: label.trim() || 'Door scanner' }),
    })
    if (res.ok) {
      const data = await res.json() as NewToken
      setNewToken(data)
      setLabel('')
      void load()
    }
    setCreating(false)
  }

  async function revoke(id: string) {
    await fetch('/api/admin/scanner-token', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    void load()
  }

  const scannerUrl = typeof window !== 'undefined' ? `${window.location.origin}/scan` : '/scan'

  async function copyLink() {
    if (!newToken) return
    const link = `${scannerUrl}#token=${newToken.token}`
    await navigator.clipboard.writeText(link).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="p-6 max-w-2xl">
      <Link href="/admin/scan" className="mb-6 flex h-14 items-center justify-center bg-[#CC0000] text-base font-semibold text-white">
        Open scanner
      </Link>
      <h1 className="text-xl font-bold text-white mb-1">Scanner Tokens</h1>
      <p className="text-zinc-400 text-sm mb-6">
        Create a token for each person scanning at the door. They open <span className="text-white font-mono">/scan</span> and paste the token — no admin access required.
      </p>

      {/* Create new */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 mb-6">
        <p className="text-sm font-medium text-white mb-3">New scanner token</p>
        <div className="flex gap-2">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (e.g. Front door - Marcus)"
            className="flex-1 bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
          />
          <button
            onClick={create}
            disabled={creating}
            className="bg-white text-black font-semibold text-sm px-4 py-2.5 rounded-xl disabled:opacity-40 whitespace-nowrap"
          >
            {creating ? 'Creating…' : 'Generate'}
          </button>
        </div>
      </div>

      {/* New token reveal */}
      {newToken && (
        <div className="bg-zinc-900 border border-green-800 rounded-2xl p-5 mb-6">
          <p className="text-green-400 text-sm font-semibold mb-1">Token created — copy it now</p>
          <p className="text-zinc-400 text-xs mb-3">This token is shown only once. Send the link below to your door staff.</p>
          <div className="bg-black rounded-xl px-4 py-3 font-mono text-xs text-zinc-300 break-all mb-3">
            {newToken.token}
          </div>
          <button
            onClick={copyLink}
            className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-sm py-3 rounded-xl transition-colors"
          >
            {copied ? '✓ Copied scanner link' : 'Copy scanner link to send'}
          </button>
          <p className="text-zinc-500 text-xs mt-2 text-center">Link opens /scan and auto-fills the token</p>
          <button onClick={() => setNewToken(null)} className="w-full text-zinc-600 text-xs mt-3 py-1">Dismiss</button>
        </div>
      )}

      {/* Token list */}
      {loading ? (
        <p className="text-zinc-500 text-sm">Loading…</p>
      ) : tokens.length === 0 ? (
        <p className="text-zinc-500 text-sm">No scanner tokens yet.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {tokens.map((t) => (
            <div key={t.id} className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-white text-sm font-medium">{t.label}</p>
                <p className="text-zinc-500 text-xs mt-0.5">
                  Created {new Date(t.createdAt).toLocaleDateString()} ·{' '}
                  <span className={t.isActive ? 'text-green-400' : 'text-zinc-600'}>
                    {t.isActive ? 'Active' : 'Revoked'}
                  </span>
                </p>
              </div>
              {t.isActive && (
                <button
                  onClick={() => revoke(t.id)}
                  className="text-red-500 hover:text-red-400 text-xs font-medium shrink-0"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
