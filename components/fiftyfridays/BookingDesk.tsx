'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { StartPayment } from '@/components/event/EmbeddedCheckout'
import { FF, OCCASIONS, OWNER_SECTIONS, PLAN_SECTIONS } from '@/lib/fiftyfridays/config'
import type { PublicFriday, PublicNight } from '@/lib/fiftyfridays/public'
import { browserSourceDomain } from '@/lib/meta/brand-params'
import { centsToDollars, readBrowserMetaCookies } from '@/lib/meta/events'
import { fbq, setAdvancedMatching, setExternalId, trackInitiateCheckout } from '@/lib/meta/pixel'
import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { formatCents } from '@/lib/tickets/money'
import { ticketReturnPath } from '@/lib/tickets/return-path'
import { FloorPlan, PlanKey, type PlanState } from './FloorPlan'

const EmbeddedCheckout = dynamic(() => import('@/components/event/EmbeddedCheckout').then((m) => m.EmbeddedCheckout), { ssr: false, loading: () => <p className="font-body text-sm text-white/60">Loading payment…</p> })

type Mode = 'rsvp' | 'section' | 'celebrate' | 'tickets'
type Kind = 'ladies_rsvp' | 'admission' | 'section' | 'celebration'
const KIND: Record<Mode, Kind> = { rsvp: 'ladies_rsvp', section: 'section', celebrate: 'celebration', tickets: 'admission' }
const REF_COOKIE = 'ff_ref'

const field = 'min-h-12 w-full rounded-none border border-white/25 bg-black px-3 font-body text-base text-white placeholder:text-white/50 focus:border-white focus:outline-none'
const primary = 'min-h-12 w-full bg-white px-6 font-display text-xl font-black uppercase tracking-wide text-black hover:bg-white/85 disabled:bg-white/30'

function promoterCode(): string | null {
  const fromUrl = new URLSearchParams(window.location.search).get('ref')?.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40)
  if (fromUrl) document.cookie = `${REF_COOKIE}=${fromUrl}; path=/; max-age=${30 * 86_400}; samesite=lax`
  return fromUrl || document.cookie.split('; ').find((c) => c.startsWith(`${REF_COOKIE}=`))?.slice(REF_COOKIE.length + 1) || null
}

export function BookingDesk({ fridays, initial, publishableKey }: { fridays: PublicFriday[]; initial: PublicNight; publishableKey: string }) {
  const [night, setNight] = useState(initial)
  const [loading, setLoading] = useState(false)
  const [mode, setMode] = useState<Mode>('section')
  const [section, setSection] = useState<string | null>(null)
  const [ticket, setTicket] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [who, setWho] = useState({ firstName: '', lastName: '', email: '', phone: '' })
  const [party, setParty] = useState('6')
  const [occasion, setOccasion] = useState('')
  const [notes, setNotes] = useState('')
  const [consent, setConsent] = useState({ email: false, sms: false, terms: false, bottles: false })
  const [step, setStep] = useState<'details' | 'pay' | 'requested'>('details')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [payDock, setPayDock] = useState<HTMLDivElement | null>(null)
  const ref = useRef<string | null>(null)
  const key = useRef('')
  const deskTop = useRef<HTMLDivElement>(null)
  const newKey = useCallback(() => { key.current = crypto.randomUUID() }, [])

  const tags = useMemo(() => ({ brand: FF.hostName, brand_id: 'fifty-fridays', event_id: FF.id, session_id: `${FF.slug}-${night.date}`, event_city: FF.venue.city, event_venue: FF.venue.name }), [night.date])
  const track = useCallback((name: string, more: Record<string, unknown> = {}) => fbq('trackCustom', name, { ...tags, source_domain: browserSourceDomain(), ...more }), [tags])

  const load = useCallback(async (date: string) => {
    const res = await fetch(`/api/fiftyfridays/availability?date=${date}`, { cache: 'no-store' }).catch(() => null)
    if (res?.ok) setNight((await res.json()) as PublicNight)
    return !!res?.ok
  }, [])

  useEffect(() => { ref.current = promoterCode(); newKey() }, [newKey])
  useEffect(() => {
    const onHash = () => {
      const m = ({ '#rsvp': 'rsvp', '#section': 'section', '#celebrate': 'celebrate', '#tickets': 'tickets' } as Record<string, Mode>)[window.location.hash]
      if (!m) return
      setMode(m); setStep('details'); setError(null); setSection(null)
      deskTop.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
    onHash()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    if (step !== 'details') return
    const t = setInterval(() => { if (!document.hidden) void load(night.date) }, 20_000)
    return () => clearInterval(t)
  }, [load, night.date, step])

  const picked = night.sections.find((s) => s.code === section) ?? null
  const chosen = night.tickets.find((t) => t.key === ticket) ?? night.tickets.find((t) => t.onSale) ?? null
  const isSection = mode === 'section' || mode === 'celebrate'
  // The server quotes this again; it refuses the payment if the two ever differ.
  const total = mode === 'section' ? night.sectionTotalCents : mode === 'tickets' && chosen ? buyerFeeQuote((chosen.totalCents - chosen.feeCents) * quantity, quantity).totalCents : 0

  async function pickDate(date: string) {
    if (date === night.date) return
    setLoading(true); setError(null); setSection(null); setStep('details'); newKey()
    if (await load(date)) window.history.replaceState(null, '', `/fiftyfridays/${date}${window.location.search}`)
    else setError('That Friday could not be loaded. Try again.')
    setLoading(false)
  }
  function pickMode(m: Mode) {
    setMode(m); setStep('details'); setError(null); setSection(null); newKey()
    if (m === 'rsvp') track('RSVPStarted')
  }
  function pickSection(code: string) {
    setSection(code); setError(null); newKey()
    const s = night.sections.find((x) => x.code === code)
    if (s && Number(party) > s.guests) setParty(String(s.guests))
    track('SectionSelected', { section: code, bottle_minimum: s?.bottles })
  }

  async function send(): Promise<{ status: number; data: Record<string, unknown> }> {
    const res = await fetch('/api/fiftyfridays/book', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: key.current, date: night.date, kind: KIND[mode], section: isSection ? section : null, admissionKey: mode === 'tickets' ? chosen?.key : null, quantity,
        ...who, partySize: Number(party), occasion: isSection ? occasion || null : null, notes: isSection ? notes : null,
        emailConsent: consent.email, smsConsent: consent.sms, terms: consent.terms, bottleTerms: consent.bottles, promoterCode: ref.current, ...readBrowserMetaCookies(),
      }),
    }).catch(() => null)
    return { status: res?.status ?? 0, data: ((await res?.json().catch(() => null)) as Record<string, unknown> | null) ?? { error: 'Could not connect. Try again.' } }
  }
  /** An expired hold gets one fresh attempt; every other answer is shown as it is. */
  async function sendFresh() {
    let r = await send()
    if (r.status === 409 && /expired|already used/i.test(String(r.data.error))) { newKey(); r = await send() }
    return r
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (isSection && !section) return setError('Pick a section on the floor plan first.')
    setError(null)
    if (mode === 'section' || mode === 'tickets') {
      setAdvancedMatching(who)
      trackInitiateCheckout({ content_name: FF.name, content_ids: [FF.id], content_type: 'product', contents: [{ id: FF.id, quantity: mode === 'tickets' ? quantity : 1 }], currency: 'USD', value: centsToDollars(total), num_items: mode === 'tickets' ? quantity : 1, ...tags, source_domain: browserSourceDomain() })
      setStep('pay')
      return
    }
    setBusy(true)
    const r = await sendFresh()
    setBusy(false)
    if (r.data.state === 'confirmed') {
      track(mode === 'rsvp' ? 'RSVPCompleted' : 'CelebrationBooked')
      window.location.assign(ticketReturnPath(String(r.data.paymentIntentId), String(r.data.clientSecret)))
    } else if (r.data.state === 'requested') {
      track('CelebrationBooked')
      setStep('requested')
    } else {
      setError(String(r.data.error ?? 'Try again.'))
      if (r.status === 409) { newKey(); setSection(null); void load(night.date) }
    }
  }

  // Apple Pay and Google Pay use the contact details typed here, so the ticket goes to the right inbox.
  const startPayment: StartPayment = async () => {
    const r = await sendFresh()
    if (r.data.state !== 'pay') return { error: String(r.data.error ?? 'Payment could not start.') }
    setExternalId(r.data.externalId as string | null, 'account')
    return { clientSecret: String(r.data.clientSecret), paymentIntentId: String(r.data.paymentIntentId), amountCents: Number(r.data.amountCents) }
  }

  const states: Record<string, PlanState> = Object.fromEntries(night.sections.map((s) => {
    const wrong = mode === 'celebrate' && !s.celebration
    const enabled = s.available && !wrong
    return [s.code, {
      enabled, mark: s.code === section ? 'selected' : !s.available ? 'taken' : wrong ? 'dim' : undefined,
      label: `Section ${s.code}, ${s.bottles} bottle minimum, up to ${s.guests} guests, ${!s.available ? 'not available' : wrong ? 'needs a reservation fee' : 'available'}`,
    } satisfies PlanState]
  }))
  const modes: { id: Mode; label: string; show: boolean }[] = [
    { id: 'rsvp', label: 'Ladies RSVP', show: !!night.rsvp }, { id: 'section', label: 'Sections', show: true },
    { id: 'celebrate', label: 'Celebrations', show: night.celebration.enabled }, { id: 'tickets', label: 'Tickets', show: night.tickets.length > 0 },
  ]
  const guestsAllowed = picked?.guests ?? night.sectionGuests
  const check = (id: keyof typeof consent, label: React.ReactNode, required = false) => (
    <label className="flex cursor-pointer items-start gap-3 py-1.5 font-body text-sm leading-snug text-white/80">
      <input type="checkbox" required={required} checked={consent[id]} onChange={(e) => setConsent({ ...consent, [id]: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-white" /><span>{label}</span>
    </label>
  )

  return (
    <div ref={deskTop} className="scroll-mt-20">
      <div className="-mx-5 overflow-x-auto px-5 pb-2 sm:mx-0 sm:px-0" role="group" aria-label="Pick a Friday">
        <div className="flex w-max gap-2">
          {fridays.map((f) => {
            const on = f.date === night.date
            const [month, day] = f.short.split(' ')
            return (
              <button key={f.date} type="button" aria-pressed={on} aria-label={f.label} disabled={loading} onClick={() => pickDate(f.date)} className={`flex h-[4.75rem] w-[4.25rem] flex-col items-center justify-center border ${on ? 'border-white bg-white text-black' : 'border-white/25 text-white hover:border-white'}`}>
                <span className="font-body text-xs">{month}</span><span className="font-display text-4xl font-black leading-none">{day}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <h2 className="font-display text-4xl font-black uppercase leading-none sm:text-5xl">{night.label.replace(/, \d{4}$/, '')}</h2>
          <p className="mt-2 font-body text-base text-white/75">{night.title ? `${night.title}. ` : ''}Doors {night.doors}, close {night.close}.{night.guests ? ` ${night.guests}` : ''}</p>
        </div>
        {!night.open ? <p className="font-body text-base text-white">Bookings are closed for this Friday.</p> : null}
        {/* eslint-disable-next-line @next/next/no-img-element -- the flyer can be hosted anywhere */}
        {night.flyerUrl ? <img src={night.flyerUrl} alt={`Flyer for ${night.label}`} className="max-h-[32rem] w-full object-contain object-left" /> : null}
      </div>
      <div role="tablist" aria-label="What to book" className="mt-7 flex gap-6 overflow-x-auto border-b border-white/20">
        {modes.filter((m) => m.show).map((m) => (
          <button key={m.id} role="tab" type="button" aria-selected={mode === m.id} onClick={() => pickMode(m.id)} className={`-mb-px min-h-12 shrink-0 border-b-4 font-display text-2xl font-black uppercase ${mode === m.id ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white'}`}>{m.label}</button>
        ))}
      </div>

      <div className={`mt-7 grid gap-10 transition-opacity ${loading ? 'opacity-40' : ''} ${isSection ? 'lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : 'max-w-xl'}`}>
        {isSection ? (
          <div>
            <p className="mb-4 max-w-xl font-body text-base text-white/80">{mode === 'celebrate' ? `Celebrating? The reservation fee is waived on the lit sections. The bottle minimum still applies.` : `Pick your section. ${formatCents(night.sectionFeeCents, 'usd')} holds it for up to ${night.sectionGuests} guests. Bottles are bought at the venue.`}</p>
            <FloorPlan states={states} onPick={night.open && step === 'details' ? pickSection : undefined} />
            <div className="mt-4"><PlanKey /></div>
            {night.bottleMenuUrl ? <p className="mt-4 font-body text-sm"><a href={night.bottleMenuUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">See the bottle menu</a></p> : null}
          </div>
        ) : null}

        <div>
          {step === 'requested' ? (
            <div role="status">
              <h3 className="font-display text-4xl font-black uppercase">Request sent</h3>
              <p className="mt-3 font-body text-base text-white/80">Section {section} is on hold for you while our team reviews it. Your QR code is emailed to {who.email} once it is approved. Nothing was charged.</p>
              <button type="button" className={`${primary} mt-6`} onClick={() => { newKey(); setSection(null); setStep('details'); void load(night.date) }}>Book something else</button>
            </div>
          ) : (
            <form onSubmit={submit}>
              {isSection ? (
                <div className="mb-5 border-b border-white/20 pb-5">
                  <label htmlFor="ff-section" className="sr-only">Section</label>
                  <select id="ff-section" value={section ?? ''} disabled={step === 'pay'} onChange={(e) => pickSection(e.target.value)} className={`${field} font-display text-2xl font-black uppercase`}>
                    <option value="" disabled>Pick a section</option>
                    {PLAN_SECTIONS.map((p) => { const s = night.sections.find((x) => x.code === p.code); return s && !OWNER_SECTIONS.includes(s.code) ? <option key={s.code} value={s.code} disabled={!states[s.code].enabled}>Section {s.code} ({s.bottles} bottle minimum){s.available ? '' : ', taken'}</option> : null })}
                  </select>
                  {picked ? (
                    <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 font-body text-base text-white/80">
                      <dt>Bottle minimum, paid at the venue</dt><dd className="text-right text-white">{picked.bottles} bottles</dd>
                      <dt>Guests</dt><dd className="text-right text-white">Up to {picked.guests}</dd>
                      <dt>Reservation fee</dt><dd className="text-right text-white">{mode === 'celebrate' ? 'Waived' : formatCents(night.sectionFeeCents, 'usd')}</dd>
                      {mode === 'section' ? <><dt>Booking fees</dt><dd className="text-right text-white">{formatCents(night.sectionTotalCents - night.sectionFeeCents, 'usd')}</dd><dt className="font-semibold text-white">Due now</dt><dd className="text-right font-semibold text-white">{formatCents(night.sectionTotalCents, 'usd')}</dd></> : null}
                    </dl>
                  ) : null}
                </div>
              ) : mode === 'rsvp' && night.rsvp ? (
                <div className="mb-5">
                  <h3 className="font-display text-4xl font-black uppercase leading-none">Ladies free{night.ladiesUntil ? ` until ${night.ladiesUntil}` : ''}</h3>
                  <p className="mt-3 font-body text-base text-white/80">{night.rsvp.eligibility}{night.ladiesUntil ? ` Your QR code stops working after ${night.ladiesUntil}, so be scanned in by then. After that, entry needs a paid ticket.` : ''}</p>
                  {!night.rsvp.onSale ? <p className="mt-3 font-body text-base font-semibold text-white">{night.rsvp.left > 0 ? 'RSVPs are closed for this Friday.' : 'RSVPs are full for this Friday.'}</p> : null}
                </div>
              ) : (
                <fieldset className="mb-5 grid gap-2" disabled={step === 'pay'}>
                  <legend className="sr-only">Ticket</legend>
                  {night.tickets.map((t) => (
                    <label key={t.key} className={`flex cursor-pointer items-center justify-between gap-4 border p-4 ${chosen?.key === t.key ? 'border-white' : 'border-white/25'} ${t.onSale ? '' : 'opacity-50'}`}>
                      <span className="flex items-center gap-3"><input type="radio" name="ticket" className="h-5 w-5 accent-white" disabled={!t.onSale} checked={chosen?.key === t.key} onChange={() => { setTicket(t.key); newKey() }} /><span><span className="block font-display text-2xl font-black uppercase leading-none">{t.name}</span><span className="font-body text-sm text-white/65">{t.onSale ? [t.note, t.eligibility].filter(Boolean).join('. ') : 'Not available'}</span></span></span>
                      <span className="shrink-0 text-right font-body text-base">{formatCents(t.totalCents, 'usd')}<span className="block text-xs text-white/60">with fees</span></span>
                    </label>
                  ))}
                  <label className="mt-1 flex items-center justify-between gap-4 font-body text-base">How many?
                    <select value={quantity} onChange={(e) => { setQuantity(Number(e.target.value)); newKey() }} className={`${field} w-24`}>{Array.from({ length: Math.max(1, chosen?.left ?? 1) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
                  </label>
                </fieldset>
              )}

              {step === 'details' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <input className={field} required maxLength={60} autoComplete="given-name" placeholder="First name" aria-label="First name" value={who.firstName} onChange={(e) => setWho({ ...who, firstName: e.target.value })} />
                    <input className={field} required maxLength={60} autoComplete="family-name" placeholder="Last name" aria-label="Last name" value={who.lastName} onChange={(e) => setWho({ ...who, lastName: e.target.value })} />
                    <input className={`${field} col-span-2`} required type="email" autoComplete="email" placeholder="Email (your QR code goes here)" aria-label="Email" value={who.email} onChange={(e) => { setWho({ ...who, email: e.target.value }); newKey() }} />
                    <input className={`${field} col-span-2`} required type="tel" autoComplete="tel" placeholder="Phone" aria-label="Phone" value={who.phone} onChange={(e) => setWho({ ...who, phone: e.target.value })} />
                    {isSection ? (
                      <>
                        <label className="font-body text-sm text-white/70">Party size<input className={`${field} mt-1`} required type="number" min={mode === 'celebrate' ? night.celebration.minParty : 1} max={guestsAllowed} value={party} onChange={(e) => setParty(e.target.value)} /></label>
                        <label className="font-body text-sm text-white/70">Occasion<select className={`${field} mt-1`} required={mode === 'celebrate'} value={occasion} onChange={(e) => setOccasion(e.target.value)}><option value="">{mode === 'celebrate' ? 'Pick one' : 'None'}</option>{OCCASIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
                        <textarea className={`${field} col-span-2 py-3`} rows={2} maxLength={1000} placeholder="Notes for the team (optional)" aria-label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
                      </>
                    ) : null}
                  </div>
                  <div className="mt-4">
                    {isSection ? check('bottles', <>I understand bottles are <strong className="text-white">not included</strong>. The {picked ? `${picked.bottles} bottle` : 'bottle'} minimum is paid at the venue, and tax, gratuity and venue charges may apply.</>, true) : null}
                    {check('terms', <>I agree to the <a className="underline" href="/terms" target="_blank">terms</a> and <a className="underline" href="/refund-policy" target="_blank">refund policy</a>. 18+ to enter, 21+ to drink, valid ID required.</>, true)}
                    {check('email', 'Email me about upcoming FIFTY FRIDAYS and Fifty Hospitality nights. (Optional)')}
                    {check('sms', 'Text me about upcoming FIFTY FRIDAYS. Message and data rates may apply, reply STOP to opt out. (Optional)')}
                  </div>
                  {mode === 'celebrate' && (night.celebration.arriveBy || night.celebration.cancellation || night.celebration.noShow) ? <p className="mt-3 font-body text-sm text-white/65">{[night.celebration.arriveBy && `Arrive by ${night.celebration.arriveBy} to keep your section.`, night.celebration.cancellation, night.celebration.noShow].filter(Boolean).join(' ')}</p> : null}
                  {error ? <p role="alert" className="mt-3 border-l-4 border-white pl-3 font-body text-base text-white">{error}</p> : null}
                  <button disabled={busy || !night.open || (mode === 'rsvp' && !night.rsvp?.onSale) || (mode === 'tickets' && !chosen?.onSale)} className={`${primary} mt-5`}>
                    {busy ? 'One moment…' : mode === 'rsvp' ? 'Get my free RSVP' : mode === 'celebrate' ? (night.celebration.approval ? 'Request this section' : 'Book this section') : `Continue to pay ${formatCents(total, 'usd')}`}
                  </button>
                </>
              ) : (
                <div>
                  <p className="font-body text-base text-white/80">{who.firstName} {who.lastName}, {who.email} <button type="button" className="ml-2 underline" onClick={() => setStep('details')}>Edit</button></p>
                  {isSection ? <p className="mt-2 font-body text-sm text-white/65">Your section is held for 15 minutes once you start paying.</p> : null}
                  {error ? <p role="alert" className="mt-3 border-l-4 border-white pl-3 font-body text-base text-white">{error}</p> : null}
                  {publishableKey ? (
                    <EmbeddedCheckout
                      publishableKey={publishableKey} amountCents={total} currency="usd" items={[{ ticketTypeId: FF.id, quantity: 1 }]} buyer={{ ...who, gender: 'PREFER_NOT_TO_SAY' }} agreed={consent.terms} payDock={payDock}
                      onNeedAgreement={() => setStep('details')} onMode={() => undefined} onContactInvalid={(errors) => { setError(Object.values(errors).find(Boolean) ?? 'Check your details.'); setStep('details') }}
                      eventId={FF.id} eventName={FF.name} metaBrand={tags} admissions={mode === 'tickets' ? quantity : 1} startPayment={startPayment}
                    />
                  ) : <p className="mt-3 font-body text-base">Card payment is not set up yet.</p>}
                  <div ref={setPayDock} className="mt-4" />
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
