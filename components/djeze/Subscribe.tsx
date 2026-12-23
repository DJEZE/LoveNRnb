'use client'

import { useState, type FormEvent } from 'react'

/** Email + SMS sign-up for DJEZE / DJEZE & Friends only (its own Brevo list when BREVO_LIST_ID_DJEZE is set). */
export function DjezeSubscribe({ title = 'Get first access', note = 'Dates, guest DJs and ticket drops. Text and email.', brand = 'djeze', brandName = 'DJEZE' }: { title?: string; note?: string; brand?: 'djeze' | 'fifty' | 'offthewall' | 'closequarterz'; brandName?: string }) {
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setState('sending')
    const res = await fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, phone: phone || undefined, brand }),
    }).catch(() => null)
    setState(res?.ok ? 'done' : 'error')
  }

  return (
    <section className="border-y border-white/10 px-5 py-14">
      <div className="mx-auto max-w-3xl text-center">
        <h2 className="font-display text-3xl font-black uppercase sm:text-4xl">{title}</h2>
        <p className="mt-2 font-body text-sm text-white/60">{note}</p>
        {state === 'done' ? (
          <p className="mt-6 font-body text-sm text-white">You&apos;re on the list.</p>
        ) : (
          <form onSubmit={submit} className="mt-6 flex flex-col gap-2 sm:flex-row">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" aria-label="Email" className="flex-1 border border-white/20 bg-black px-4 py-3 font-body text-sm text-white" />
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (for texts)" aria-label="Phone" className="flex-1 border border-white/20 bg-black px-4 py-3 font-body text-sm text-white" />
            <button disabled={state === 'sending'} className="bg-white px-6 py-3 font-body text-xs font-bold uppercase tracking-[0.2em] text-black disabled:opacity-50">
              {state === 'sending' ? 'Joining…' : 'Join'}
            </button>
          </form>
        )}
        {state === 'error' && <p className="mt-2 font-body text-xs text-red-400">That didn&apos;t go through. Try again.</p>}
        <p className="mt-3 font-body text-[11px] text-white/35">By joining you agree to receive {brandName} updates. Message &amp; data rates may apply. Reply STOP to opt out.</p>
      </div>
    </section>
  )
}
