'use client'

import { useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'

export default function ResetPasswordPage() {
  const router = useRouter()
  const params = useSearchParams()
  const token = params.get('token') ?? ''
  const [form, setForm] = useState({ password: '', confirmPassword: '' })
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (!token) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center px-5">
        <p className="text-red-400">Invalid or missing reset link.</p>
        <Link href="/account/forgot-password" className="mt-4 text-sm text-zinc-400 underline">Request a new one</Link>
      </div>
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (form.password !== form.confirmPassword) { setError('Passwords do not match'); return }
    setPending(true)
    setError(null)
    const res = await fetch('/api/auth/customer/reset-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, password: form.password }),
      credentials: 'include',
    })
    const body = await res.json() as { error?: string }
    if (!res.ok) { setError(body.error ?? 'Could not reset password'); setPending(false); return }
    router.push('/account?reset=1')
  }

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center px-5 py-16">
      <Link href="/" className="mb-8 font-display text-2xl font-black tracking-tight text-white">LoveNRnB.</Link>
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold text-white mb-1">Set new password</h1>
        <p className="text-sm text-zinc-500 mb-6">Choose a strong password for your account.</p>
        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">New password</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-3 text-sm focus:outline-none focus:border-[#CC0000]"
            />
          </label>
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Confirm password</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-3 text-sm focus:outline-none focus:border-[#CC0000]"
            />
          </label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={pending} className="w-full bg-[#CC0000] text-white py-3 text-sm font-semibold uppercase tracking-wider disabled:opacity-40">
            {pending ? 'Saving…' : 'Set new password'}
          </button>
        </form>
      </div>
    </div>
  )
}
