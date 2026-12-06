'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'

type Customer = {
  id: string
  name: string
  email: string
  phone: string | null
  city: string | null
  emailVerified: boolean
  marketingEmail: boolean
  marketingSms: boolean
}

export default function SettingsPage() {
  const router = useRouter()
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [form, setForm] = useState({ name: '', phone: '', city: '', marketingEmail: true, marketingSms: true })
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    fetch('/api/auth/customer/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((data: { customer: Customer | null }) => {
        if (!data.customer) { router.push('/account/login?redirect=/account/settings'); return }
        setCustomer(data.customer)
        setForm({ name: data.customer.name, phone: data.customer.phone ?? '', city: data.customer.city ?? '', marketingEmail: data.customer.marketingEmail, marketingSms: data.customer.marketingSms })
      })
      .catch(() => router.push('/account/login'))
  }, [router])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setMsg(null)
    const res = await fetch('/api/auth/customer/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(form),
      credentials: 'include',
    })
    const body = await res.json() as { ok?: boolean; error?: string; customer?: Customer }
    if (res.ok && body.customer) {
      setCustomer(body.customer)
      setMsg({ text: 'Saved', ok: true })
    } else {
      setMsg({ text: body.error ?? 'Could not save', ok: false })
    }
    setPending(false)
    setTimeout(() => setMsg(null), 3000)
  }

  if (!customer) return <div className="min-h-screen bg-black flex items-center justify-center"><span className="text-zinc-500 text-sm">Loading…</span></div>

  return (
    <div className="min-h-screen bg-black text-white">
      <Navigation />
      <div className="pt-24 pb-16 px-5 max-w-xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link href="/account" className="text-zinc-500 hover:text-white text-sm">← Dashboard</Link>
          <h1 className="text-2xl font-bold">Account settings</h1>
        </div>

        <div className="mb-6 border border-zinc-800 p-4">
          <p className="text-sm text-zinc-400 mb-1">Email</p>
          <p className="text-white">{customer.email}</p>
          {!customer.emailVerified && <p className="text-xs text-amber-400 mt-1">Not verified</p>}
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <FieldInput label="Full name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required autoComplete="name" />
          <FieldInput label="Phone number" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} type="tel" autoComplete="tel" />
          <FieldInput label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} placeholder="e.g. Houston" />

          <div className="border border-zinc-800 p-4 space-y-3">
            <p className="text-xs uppercase tracking-wider text-zinc-500">Marketing preferences</p>
            <label className="flex items-center gap-3 text-sm text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={form.marketingEmail} onChange={(e) => setForm({ ...form, marketingEmail: e.target.checked })} className="w-4 h-4 accent-[#CC0000]" />
              Email updates about events and promotions
            </label>
            <label className="flex items-center gap-3 text-sm text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={form.marketingSms} onChange={(e) => setForm({ ...form, marketingSms: e.target.checked })} className="w-4 h-4 accent-[#CC0000]" />
              SMS updates about events and promotions
            </label>
          </div>

          <div className="flex items-center gap-4">
            <button type="submit" disabled={pending} className="bg-[#CC0000] text-white px-5 py-3 text-sm font-semibold uppercase tracking-wider disabled:opacity-40">
              {pending ? 'Saving…' : 'Save changes'}
            </button>
            {msg && <span className={`text-sm ${msg.ok ? 'text-green-400' : 'text-red-400'}`}>{msg.text}</span>}
          </div>
        </form>
      </div>
      <Footer />
    </div>
  )
}

function FieldInput({ label, value, onChange, required, type = 'text', autoComplete, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; required?: boolean; type?: string; autoComplete?: string; placeholder?: string
}) {
  return (
    <label className="block">
      <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">{label}</span>
      <input
        type={type}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-3 text-sm focus:outline-none focus:border-[#CC0000]"
      />
    </label>
  )
}
