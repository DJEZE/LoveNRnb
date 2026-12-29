'use client'

import { useState, type FormEvent } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Suspense } from 'react'
import { safeAdminNext } from '@/lib/admin/next-path'

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const searchParams = useSearchParams()
  const router = useRouter()
  const next = safeAdminNext(searchParams.get('next'))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'login', email, password }),
      })
      const body = await res.json().catch(() => ({})) as { error?: string }
      if (!res.ok) {
        setError(body.error ?? 'Login failed')
        setPending(false)
        return
      }
      router.replace(next)
    } catch {
      setError('Could not reach server')
      setPending(false)
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <p className="font-display font-black text-[#CC0000] uppercase text-sm tracking-widest mb-1">LoveNRnB</p>
        <h1 className="text-white text-2xl font-bold mb-8">Admin login</h1>
        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
            />
          </label>
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
            />
          </label>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="w-full bg-[#CC0000] text-white py-3 text-sm font-medium uppercase tracking-wider disabled:opacity-40"
          >
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  )
}

export default function AdminLoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
