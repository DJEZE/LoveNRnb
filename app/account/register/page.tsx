'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function RegisterPage() {
  const router = useRouter()
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (form.password !== form.confirmPassword) { setError('Passwords do not match'); return }
    setPending(true)
    setError(null)
    const res = await fetch('/api/auth/customer/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: form.name, email: form.email, password: form.password }),
      credentials: 'include',
    })
    const body = await res.json() as { error?: string }
    if (!res.ok) { setError(body.error ?? 'Registration failed'); setPending(false); return }
    router.push('/account?welcome=1')
  }

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center px-5 py-16">
      <Link href="/" className="mb-8 font-display text-2xl font-black tracking-tight text-white">LoveNRnB.</Link>
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold text-white mb-1">Create account</h1>
        <p className="text-sm text-zinc-500 mb-6">Already have one? <Link href="/account/login" className="text-white underline">Sign in</Link></p>

        <a
          href="/api/auth/customer/google"
          className="flex w-full items-center justify-center gap-3 border border-zinc-700 py-3 text-sm text-white hover:border-white transition-colors mb-4"
        >
          <GoogleIcon />
          Continue with Google
        </a>

        <div className="flex items-center gap-3 mb-4">
          <div className="flex-1 border-t border-zinc-800" />
          <span className="text-xs text-zinc-600">or</span>
          <div className="flex-1 border-t border-zinc-800" />
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Full name</span>
            <input
              type="text"
              autoComplete="name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-3 text-sm focus:outline-none focus:border-[#CC0000]"
            />
          </label>
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-3 text-sm focus:outline-none focus:border-[#CC0000]"
            />
          </label>
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Password</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-3 text-sm focus:outline-none focus:border-[#CC0000]"
            />
            <span className="text-xs text-zinc-600 mt-1 block">At least 8 characters</span>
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
            {pending ? 'Creating account…' : 'Create account'}
          </button>
          <p className="text-xs text-zinc-600 text-center">
            By creating an account you agree to our{' '}
            <Link href="/terms" className="underline">Terms</Link> and{' '}
            <Link href="/privacy" className="underline">Privacy Policy</Link>.
          </p>
        </form>
      </div>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20H24v8h11.3C33.7 33.1 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.5 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20c11 0 19.7-8 19.7-20 0-1.3-.1-2.7-.1-4z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.1 18.9 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.5 29.3 4 24 4 16.3 4 9.7 8.4 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-1.9 13.5-5l-6.2-5.2C29.4 35.5 26.8 36 24 36c-5.2 0-9.6-2.9-11.3-7L6 34.3C9.3 39.8 16.1 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20H24v8h11.3c-0.8 2.1-2.2 3.9-4 5.2l6.2 5.2C40.8 35 44 29.9 44 24c0-1.3-.1-2.7-.4-4z" />
    </svg>
  )
}
