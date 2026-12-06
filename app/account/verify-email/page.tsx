'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'

export default function VerifyEmailPage() {
  const params = useSearchParams()
  const token = params.get('token')
  const [status, setStatus] = useState<'verifying' | 'success' | 'error' | 'resent'>('verifying')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!token) { setStatus('error'); setMsg('No verification token found.'); return }
    fetch('/api/auth/customer/verify-email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then((r) => r.json())
      .then((body: { error?: string }) => {
        if (body.error) { setStatus('error'); setMsg(body.error) }
        else setStatus('success')
      })
      .catch(() => { setStatus('error'); setMsg('Something went wrong.') })
  }, [token])

  async function resend() {
    const res = await fetch('/api/auth/customer/verify-email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ resend: true }),
      credentials: 'include',
    })
    if (res.ok) setStatus('resent')
  }

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center px-5">
      <Link href="/" className="mb-8 font-display text-2xl font-black tracking-tight text-white">LoveNRnB.</Link>
      <div className="w-full max-w-sm text-center">
        {status === 'verifying' && <p className="text-zinc-400">Verifying…</p>}
        {status === 'success' && (
          <>
            <p className="text-2xl font-bold text-white mb-3">Email verified</p>
            <p className="text-zinc-400 mb-6">Your account is ready.</p>
            <Link href="/account" className="bg-[#CC0000] text-white px-6 py-3 text-sm font-semibold uppercase tracking-wider">Go to dashboard</Link>
          </>
        )}
        {status === 'error' && (
          <>
            <p className="text-2xl font-bold text-white mb-3">Link expired</p>
            <p className="text-zinc-400 mb-6">{msg}</p>
            <button onClick={() => void resend()} className="bg-[#CC0000] text-white px-6 py-3 text-sm font-semibold uppercase tracking-wider">Resend verification email</button>
          </>
        )}
        {status === 'resent' && (
          <>
            <p className="text-2xl font-bold text-white mb-3">Email sent</p>
            <p className="text-zinc-400">Check your inbox for a new verification link.</p>
          </>
        )}
      </div>
    </div>
  )
}
