'use client'

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { BUDGETS, PARTNERSHIP_TYPES } from '@/lib/fhg/forms'
import { trackLead } from '@/lib/meta/pixel'
import { btnSolid } from './ui'

type Brand = { slug: string; name: string }

function useSend(url: string, lead: Record<string, unknown>) {
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)
  async function send(body: Record<string, unknown>) {
    setState('sending'); setError(null)
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    if (res?.ok) { setState('done'); trackLead({ source_domain: 'fiftyhospitality.com', ...lead }); return }
    const data = (await res?.json().catch(() => null)) as { error?: string } | null
    setState('idle'); setError(data?.error ?? 'That did not go through. Check your connection and try again.')
  }
  return { state, error, send }
}

function Field({ label, name, type = 'text', required, wide, autoComplete, children }: { label: string; name: string; type?: string; required?: boolean; wide?: boolean; autoComplete?: string; children?: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="font-body text-sm text-white/70">{label}{required ? '' : ' (optional)'}</label>
      {children ? children(id) : <input id={id} name={name} type={type} required={required} autoComplete={autoComplete} className="fhg-field font-body" />}
    </div>
  )
}
const Trap = () => <input name="fax" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-px w-px" />
const Select = ({ id, name, options, blank, required }: { id: string; name: string; options: readonly (string | readonly [string, string])[]; blank: string; required?: boolean }) => (
  <select id={id} name={name} required={required} defaultValue="" className="fhg-field font-body"><option value="">{blank}</option>{options.map((o) => { const [v, l] = typeof o === 'string' ? [o, o] : o; return <option key={v} value={v}>{l}</option> })}</select>
)
const Done = ({ title, children }: { title: string; children: ReactNode }) => <div role="status" className="border-t border-white/30 pt-8"><p className="fhg-d fhg-md">{title}</p><p className="mt-4 max-w-lg font-body text-lg text-white/75">{children}</p></div>
const values = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return new FormData(e.currentTarget) }

export function PartnershipForm({ brands }: { brands: Brand[] }) {
  // Links like /partnerships?brand=offthewall&type=Sponsorship open with those choices made.
  const [pre, setPre] = useState({ brand: '', type: '' })
  useEffect(() => { const q = new URLSearchParams(window.location.search); setPre({ brand: q.get('brand') ?? '', type: q.get('type') ?? '' }) }, [])
  const { state, error, send } = useSend('/api/fhg/inquiry', { content_name: 'partnership_inquiry' })
  if (state === 'done') return <Done title="We have it.">Your inquiry went straight to our partnerships team. We will reply by email.</Done>
  return (
    <form onSubmit={(e) => void send({ kind: 'partnership', ...Object.fromEntries(values(e)) })} className="relative grid gap-x-10 gap-y-7 sm:grid-cols-2">
      <Trap />
      <Field label="Full name" name="name" required autoComplete="name" />
      <Field label="Company" name="company" required autoComplete="organization" />
      <Field label="Job title" name="jobTitle" autoComplete="organization-title" />
      <Field label="Email" name="email" type="email" required autoComplete="email" />
      <Field label="Phone" name="phone" type="tel" autoComplete="tel" />
      <Field label="Website" name="website" autoComplete="url" />
      <Field label="Partnership type" name="partnershipType" required>{(id) => <select id={id} name="partnershipType" required value={pre.type} onChange={(e) => setPre({ ...pre, type: e.target.value })} className="fhg-field font-body"><option value="">Choose one</option>{PARTNERSHIP_TYPES.map((t) => <option key={t}>{t}</option>)}</select>}</Field>
      <Field label="Interested brand" name="brand">{(id) => <select id={id} name="brand" value={pre.brand} onChange={(e) => setPre({ ...pre, brand: e.target.value })} className="fhg-field font-body"><option value="">Open to all</option>{brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select>}</Field>
      <Field label="Estimated budget range" name="budget">{(id) => <Select id={id} name="budget" options={BUDGETS} blank="Choose one" />}</Field>
      <Field label="Desired city" name="city" autoComplete="address-level2" />
      <Field label="Desired timeline" name="timeline" wide />
      <Field label="Message" name="message" required wide>{(id) => <textarea id={id} name="message" rows={5} required maxLength={4000} className="fhg-field font-body" />}</Field>
      {error ? <p role="alert" className="font-body text-base text-[#ff6b81] sm:col-span-2">{error}</p> : null}
      <div className="sm:col-span-2"><button disabled={state === 'sending'} className={`${btnSolid} disabled:opacity-50`}>{state === 'sending' ? 'Sending' : 'Send Inquiry'}</button></div>
    </form>
  )
}

export function ContactForm() {
  const { state, error, send } = useSend('/api/fhg/inquiry', { content_name: 'contact' })
  if (state === 'done') return <Done title="Message sent.">Our team will reply by email.</Done>
  return (
    <form onSubmit={(e) => void send({ kind: 'contact', ...Object.fromEntries(values(e)) })} className="relative grid gap-x-10 gap-y-7 sm:grid-cols-2">
      <Trap />
      <Field label="Full name" name="name" required autoComplete="name" />
      <Field label="Email" name="email" type="email" required autoComplete="email" />
      <Field label="Phone" name="phone" type="tel" autoComplete="tel" />
      <Field label="Company" name="company" autoComplete="organization" />
      <Field label="Message" name="message" required wide>{(id) => <textarea id={id} name="message" rows={5} required maxLength={4000} className="fhg-field font-body" />}</Field>
      {error ? <p role="alert" className="font-body text-base text-[#ff6b81] sm:col-span-2">{error}</p> : null}
      <div className="sm:col-span-2"><button disabled={state === 'sending'} className={`${btnSolid} disabled:opacity-50`}>{state === 'sending' ? 'Sending' : 'Send Message'}</button></div>
    </form>
  )
}

/** Nothing is ticked ahead of time. Email and texts are separate choices, and only picked brands are used. */
export function NewsletterForm({ brands }: { brands: Brand[] }) {
  const { state, error, send } = useSend('/api/fhg/subscribe', { content_name: 'newsletter' })
  const [sms, setSms] = useState(false)
  if (state === 'done') return <Done title="You're in.">You will only hear about the brands you picked. Unsubscribe any time.</Done>
  const box = 'flex cursor-pointer items-start gap-3 py-1.5 font-body text-base text-white/85'
  return (
    <form
      onSubmit={(e) => { const f = values(e); void send({ firstName: f.get('firstName'), email: f.get('email'), phone: f.get('phone'), city: f.get('city'), fax: f.get('fax'), brands: f.getAll('brands'), emailConsent: f.get('emailConsent') === 'on', smsConsent: f.get('smsConsent') === 'on' }) }}
      className="relative grid gap-x-10 gap-y-7 sm:grid-cols-2"
    >
      <Trap />
      <Field label="First name" name="firstName" required autoComplete="given-name" />
      <Field label="Email" name="email" type="email" required autoComplete="email" />
      <div><label htmlFor="fhg-news-phone" className="font-body text-sm text-white/70">Phone number{sms ? '' : ' (optional)'}</label><input id="fhg-news-phone" name="phone" type="tel" required={sms} autoComplete="tel" className="fhg-field font-body" /></div>
      <Field label="City" name="city" autoComplete="address-level2" />
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 font-body text-sm text-white/70">Which brands do you want to hear about?</legend>
        <div className="grid sm:grid-cols-2">{[...brands, { slug: 'fifty-hospitality', name: 'Fifty Hospitality Group' }].map((b) => <label key={b.slug} className={box}><input type="checkbox" name="brands" value={b.slug} className="mt-1 h-4 w-4" />{b.name}</label>)}</div>
      </fieldset>
      <fieldset className="border-t border-white/20 pt-5 sm:col-span-2">
        <legend className="sr-only">How we may contact you</legend>
        <label className={box}><input type="checkbox" name="emailConsent" className="mt-1 h-4 w-4 shrink-0" />Email me updates from the brands I picked.</label>
        <label className={box}><input type="checkbox" name="smsConsent" checked={sms} onChange={(e) => setSms(e.target.checked)} className="mt-1 h-4 w-4 shrink-0" /><span>Text me updates from the brands I picked. <span className="text-white/60">Message and data rates may apply. Reply STOP to opt out. Not required to buy tickets.</span></span></label>
      </fieldset>
      {error ? <p role="alert" className="font-body text-base text-[#ff6b81] sm:col-span-2">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-6 sm:col-span-2"><button disabled={state === 'sending'} className={`${btnSolid} disabled:opacity-50`}>{state === 'sending' ? 'Sending' : 'Subscribe'}</button><a href="https://www.lovenrnb.com/privacy" className="font-body text-sm text-white/60 underline underline-offset-4">Privacy Policy</a></div>
    </form>
  )
}
