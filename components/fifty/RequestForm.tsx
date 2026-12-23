'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'

export type FormEventOption = { id: string; label: string; guestlistOpen: boolean; guestlistReason: string | null }
export type FormSection = {
  id: string; eventId: string; name: string; capacity: number; feeCents: number; bottleMinCents: number
  includedAdmissions: number; left: number; birthdayFeeWaived: boolean; conditions: string | null
}

const input = 'w-full border border-white/15 bg-black px-4 py-3 font-body text-sm text-white placeholder:text-white/35 focus:border-[#F3062D] focus:outline-none'
const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`

/** One form for guestlist, sections, birthdays, team applications and contact. The server re-checks everything. */
export function RequestForm({ kind, events = [], sections = [], site = 'fiftyhospitality', defaultEventId, submitLabel }: {
  kind: 'guestlist' | 'section' | 'birthday' | 'join' | 'contact'
  events?: FormEventOption[]
  sections?: FormSection[]
  site?: string
  defaultEventId?: string
  submitLabel: string
}) {
  const [eventId, setEventId] = useState(defaultEventId ?? events[0]?.id ?? '')
  const [sectionId, setSectionId] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [partySize, setPartySize] = useState(kind === 'guestlist' ? 1 : 4)
  const [occasion, setOccasion] = useState(kind === 'birthday' ? 'Birthday' : '')
  const [message, setMessage] = useState('')
  const [promoter, setPromoter] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Promoter links: ?p=<code>. Kept for this visit so the promoter gets credit.
    const fromUrl = new URLSearchParams(window.location.search).get('p')
    try {
      if (fromUrl) sessionStorage.setItem('fifty_promoter', fromUrl)
      setPromoter(fromUrl ?? sessionStorage.getItem('fifty_promoter'))
    } catch {
      setPromoter(fromUrl)
    }
  }, [])

  const event = events.find((e) => e.id === eventId)
  const eventSections = useMemo(() => sections.filter((s) => s.eventId === eventId), [sections, eventId])
  const section = eventSections.find((s) => s.id === sectionId)
  const celebrating = /birthday|anniversary/i.test(occasion)
  const needsEvent = kind === 'guestlist' || kind === 'section'
  const showSections = kind === 'section' || kind === 'birthday'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setState('sending')
    const res = await fetch('/api/nightlife/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, site, eventId: eventId || undefined, sectionId: sectionId || undefined, name, email, phone, partySize, occasion, message, promoter }),
    }).catch(() => null)
    const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined
    if (res?.ok) setState('done')
    else {
      setState('idle')
      setError(data?.error ?? 'That didn’t go through. Try again.')
    }
  }

  if (state === 'done') {
    return (
      <div className="border border-[#F3062D]/40 p-6">
        <p className="font-display text-2xl font-black uppercase">{kind === 'guestlist' ? 'You’re on the list' : 'Request received'}</p>
        <p className="mt-2 font-body text-sm text-white/65">
          {kind === 'guestlist' ? 'Bring a valid ID and arrive before the guestlist cutoff.' : 'Our team will reach out to confirm. Nothing has been charged.'}
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      {needsEvent || (kind === 'birthday' && events.length > 0) ? (
        <label className="grid gap-1 font-body text-[11px] uppercase tracking-[0.2em] text-white/50">Event
          <select value={eventId} onChange={(e) => { setEventId(e.target.value); setSectionId('') }} className={input} required={needsEvent}>
            {kind === 'birthday' ? <option value="">Not sure yet</option> : null}
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.label}</option>)}
          </select>
        </label>
      ) : null}
      {kind === 'guestlist' && event && !event.guestlistOpen ? <p className="font-body text-sm text-amber-300">{event.guestlistReason}</p> : null}

      {showSections && eventSections.length > 0 ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-body text-[11px] uppercase tracking-[0.2em] text-white/50">Section</legend>
          {eventSections.map((s) => {
            const waived = celebrating && s.birthdayFeeWaived && s.feeCents > 0
            return (
              <label key={s.id} className={`flex cursor-pointer items-start justify-between gap-3 border p-4 ${sectionId === s.id ? 'border-[#F3062D]' : 'border-white/15'} ${s.left <= 0 ? 'opacity-40' : ''}`}>
                <span className="flex items-start gap-3">
                  <input type="radio" name="section" value={s.id} disabled={s.left <= 0} checked={sectionId === s.id} onChange={() => setSectionId(s.id)} required={kind === 'section'} className="mt-1" />
                  <span>
                    <span className="block font-display text-lg font-black uppercase">{s.name}</span>
                    <span className="block font-body text-xs text-white/55">Up to {s.capacity} guests{s.includedAdmissions ? ` · ${s.includedAdmissions} admissions included` : ''}</span>
                    {s.conditions ? <span className="block font-body text-xs text-white/40">{s.conditions}</span> : null}
                  </span>
                </span>
                <span className="text-right font-body text-xs">
                  <span className="block text-white">{waived ? <><s className="text-white/40">{usd(s.feeCents)}</s> Fee waived</> : `${usd(s.feeCents)} reservation fee`}</span>
                  <span className="block text-white/55">{usd(s.bottleMinCents)} bottle minimum</span>
                  <span className="block text-white/40">{s.left <= 0 ? 'Booked' : `${s.left} left`}</span>
                </span>
              </label>
            )
          })}
          <p className="font-body text-[11px] text-white/40">The reservation fee holds the section. The bottle minimum is spent at the venue on the night; tax and gratuity are extra.</p>
        </fieldset>
      ) : showSections && eventId ? <p className="font-body text-sm text-white/50">Sections for this event aren’t listed yet. Send a request and we’ll reach out.</p> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Full name" aria-label="Full name" className={input} />
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="Email" aria-label="Email" className={input} />
        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required={kind !== 'contact'} placeholder="Phone" aria-label="Phone" className={input} />
        {kind === 'guestlist' || kind === 'section' || kind === 'birthday' ? (
          <input type="number" min={1} max={30} value={partySize} onChange={(e) => setPartySize(Number(e.target.value))} placeholder="Party size" aria-label="Party size" className={input} />
        ) : null}
        {kind === 'section' || kind === 'birthday' ? (
          <select value={occasion} onChange={(e) => setOccasion(e.target.value)} className={input} aria-label="Occasion">
            <option value="">No special occasion</option>
            <option>Birthday</option>
            <option>Anniversary</option>
            <option>Bachelorette / Bachelor</option>
            <option>Graduation</option>
            <option>Other celebration</option>
          </select>
        ) : null}
      </div>
      {kind === 'join' || kind === 'contact' || kind === 'birthday' ? (
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} required={kind !== 'birthday'} placeholder={kind === 'join' ? 'Which role (promoter, host, photographer, street team…) and a bit about you. Instagram handle helps.' : kind === 'birthday' ? 'Anything we should know?' : 'How can we help?'} aria-label="Message" className={input} />
      ) : null}
      {error ? <p className="font-body text-sm text-red-400">{error}</p> : null}
      <button disabled={state === 'sending' || (kind === 'guestlist' && !!event && !event.guestlistOpen)} className="bg-[#F3062D] px-6 py-4 font-body text-xs font-bold uppercase tracking-[0.25em] text-white disabled:opacity-40">
        {state === 'sending' ? 'Sending…' : submitLabel}
      </button>
      {promoter ? <p className="font-body text-[11px] text-white/35">Referred by {promoter}</p> : null}
    </form>
  )
}
