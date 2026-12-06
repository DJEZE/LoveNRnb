'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    await fetch('/api/auth/customer/forgot-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    setSent(true)
    setPending(false)
  }

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center px-5 py-16">
      <Link href="/" className="mb-8 font-display text-2xl font-black tracking-tight text-white">LoveNRnB.</Link>
      <div className="w-full max-w-sm">
        {sent ? (
          <>
            <h1 className="text-2xl font-bold text-white mb-3">Check your email</h1>
            <p className="text-sm text-zinc-400 mb-6">If an account exists for <strong className="text-white">{email}</strong>, we sent a password reset link. Check your inbox and spam folder.</p>
            <Link href="/account/login" className="text-sm text-zinc-400 hover:text-white underline">Back to sign in</Link>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-white mb-1">Forgot password?</h1>
            <p className="text-sm text-zinc-500 mb-6">Enter your email and we&apos;ll send a reset link.</p>
            <form onSubmit={onSubmit} className="space-y-4">
              <label className="block">
                <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Email</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-3 text-sm focus:outline-none focus:border-[#CC0000]"
                />
              </label>
              <button type="submit" disabled={pending} className="w-full bg-[#CC0000] text-white py-3 text-sm font-semibold uppercase tracking-wider disabled:opacity-40">
                {pending ? 'Sending…' : 'Send reset link'}
              </button>
              <p className="text-center"><Link href="/account/login" className="text-sm text-zinc-500 hover:text-white underline">Back to sign in</Link></p>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
