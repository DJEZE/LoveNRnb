'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

type Tier = { id: string; name: string; price: string }

export default function NewEventPage() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [heroUrl, setHeroUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [showDesc, setShowDesc] = useState(false)
  const [startsDate, setStartsDate] = useState('')
  const [startsTime, setStartsTime] = useState('')
  const [endsDate, setEndsDate] = useState('')
  const [endsTime, setEndsTime] = useState('')
  const [agePolicy, setAgePolicy] = useState('18+')
  const [dresscode, setDresscode] = useState('')
  const [venueName, setVenueName] = useState('')
  const [venueAddress, setVenueAddress] = useState('')
  const [venueCity, setVenueCity] = useState('')
  const [venueState, setVenueState] = useState('')
  const [venuePostalCode, setVenuePostalCode] = useState('')
  const [venueTimezone, setVenueTimezone] = useState('America/Chicago')
  const [tiers, setTiers] = useState<Tier[]>([{ id: '1', name: 'General Admission', price: '' }])

  async function uploadImage(file: File) {
    setUploading(true)
    const fd = new FormData()
    fd.append('file', file)
    try {
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd })
      const body = await res.json().catch(() => ({})) as { url?: string; error?: string }
      if (res.ok && body.url) setHeroUrl(body.url)
      else setError(body.error ?? 'Upload failed')
    } catch {
      setError('Upload failed')
    }
    setUploading(false)
  }

  function addTier() {
    setTiers((t) => [...t, { id: String(Date.now()), name: '', price: '' }])
  }

  function updateTier(id: string, field: 'name' | 'price', value: string) {
    setTiers((ts) => ts.map((t) => t.id === id ? { ...t, [field]: value } : t))
  }

  function removeTier(id: string) {
    setTiers((ts) => ts.filter((t) => t.id !== id))
  }

  function slugify(val: string) {
    return val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setError('Event name is required'); return }
    if (!startsDate || !startsTime) { setError('Start date and time are required'); return }
    if (!venueName.trim() || !venueCity.trim() || !venueState.trim()) { setError('Venue name, city, and state are required'); return }

    setPending(true)
    setError(null)

    try {
      const startsAt = new Date(`${startsDate}T${startsTime}`)
      const endsAt = endsDate && endsTime ? new Date(`${endsDate}T${endsTime}`) : null

      const venueRes = await fetch('/api/admin/venues', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: venueName, address: venueAddress, city: venueCity, state: venueState, postalCode: venuePostalCode, timezone: venueTimezone }),
      })
      const venueBody = await venueRes.json().catch(() => ({})) as { id?: string; error?: string }
      if (!venueRes.ok) { setError(venueBody.error ?? 'Could not create venue'); setPending(false); return }

      const eventRes = await fetch('/api/admin/events', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          venueId: venueBody.id,
          name: name.trim(),
          slug: slugify(name),
          description: description.trim(),
          agePolicy,
          dresscode: dresscode || null,
          startsAt: startsAt.toISOString(),
          doorsAt: startsAt.toISOString(),
          endsAt: endsAt?.toISOString() ?? null,
          heroImageUrl: heroUrl || null,
          status: 'draft',
          salesMode: 'onsale',
          confirmation: 'founder_confirmed',
          feeMode: 'all_in',
        }),
      })
      const eventBody = await eventRes.json().catch(() => ({})) as { id?: string; error?: string }
      if (!eventRes.ok) { setError(eventBody.error ?? 'Could not create event'); setPending(false); return }

      // Create ticket tiers
      const validTiers = tiers.filter((t) => t.name.trim() && t.price)
      for (const tier of validTiers) {
        await fetch('/api/admin/ticket-types', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            eventId: eventBody.id,
            name: tier.name.trim(),
            priceCents: Math.round(Number(tier.price) * 100),
            inventoryCap: 500,
            admits: 1,
            minPerOrder: 1,
            maxPerOrder: 8,
            visibility: 'public',
          }),
        })
      }

      router.push(`/admin/events/${eventBody.id}`)
    } catch {
      setError('Request failed')
      setPending(false)
    }
  }

  const tzOffset = { 'America/New_York': 'GMT-5', 'America/Chicago': 'GMT-6', 'America/Denver': 'GMT-7', 'America/Los_Angeles': 'GMT-8' }
  const tz = tzOffset[venueTimezone as keyof typeof tzOffset] ?? 'GMT'

  return (
    <form onSubmit={onSubmit} className="bg-black min-h-screen pb-28">

      {/* Full-bleed hero upload */}
      <label className="block relative cursor-pointer group">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          disabled={uploading}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(f) }}
        />
        <div className="relative h-72 overflow-hidden bg-black">
          {heroUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={heroUrl} alt="" className="w-full h-full object-cover object-center" />
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="bg-white/90 text-black text-sm font-medium px-5 py-2.5 rounded-full">Replace image</span>
              </div>
            </>
          ) : (
            <>
              {/* Grid placeholder matching POSH */}
              <svg className="w-full h-full" viewBox="0 0 400 288" preserveAspectRatio="xMidYMid slice">
                <defs>
                  <radialGradient id="glow" cx="50%" cy="50%" r="60%">
                    <stop offset="0%" stopColor="#444" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#000" stopOpacity="1" />
                  </radialGradient>
                </defs>
                {/* Perspective grid lines - horizontal */}
                {Array.from({ length: 12 }, (_, i) => {
                  const y = (i / 11) * 288
                  const vanishX = 200
                  const vanishY = 144
                  const spread = 1 + Math.abs(y - vanishY) / 60
                  return <line key={`h${i}`} x1={vanishX - 400 * spread} y1={y} x2={vanishX + 400 * spread} y2={y} stroke="#334" strokeWidth="0.6" />
                })}
                {/* Vertical lines converging to center */}
                {Array.from({ length: 16 }, (_, i) => {
                  const x = (i / 15) * 400
                  return <line key={`v${i}`} x1={200} y1={144} x2={x} y2={i < 8 ? 0 : 288} stroke="#334" strokeWidth="0.6" />
                })}
                <rect width="400" height="288" fill="url(#glow)" />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="bg-zinc-800/90 text-white text-sm font-medium px-5 py-2.5 rounded-full border border-zinc-700">
                  {uploading ? 'Uploading…' : 'Upload event image'}
                </span>
              </div>
            </>
          )}
        </div>
      </label>

      <div className="px-5 py-6 space-y-0">

        {/* Event name */}
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My Event Name"
          className="w-full bg-transparent text-zinc-400 placeholder-zinc-600 text-3xl font-bold leading-tight focus:outline-none focus:text-white mb-5"
        />

        {/* Short summary / description */}
        {!showDesc ? (
          <button
            type="button"
            onClick={() => setShowDesc(true)}
            className="inline-flex items-center gap-2 bg-zinc-900 border border-zinc-800 text-white text-sm font-medium px-4 py-2.5 rounded-xl mb-6 hover:bg-zinc-800 transition-colors"
          >
            <span className="text-zinc-400 text-lg leading-none">+</span>
            Short Summary
          </button>
        ) : (
          <div className="mb-6">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your event…"
              rows={3}
              autoFocus
              className="w-full bg-zinc-900 border border-zinc-800 text-white px-4 py-3 text-sm rounded-xl focus:outline-none focus:border-zinc-600 resize-none placeholder-zinc-600"
            />
          </div>
        )}

        <div className="border-t border-zinc-900 mb-6" />

        {/* Dates */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-4">
            <svg className="w-5 h-5 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-white font-semibold text-base">Dates</span>
          </div>
          <div className="bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-800">
            <div className="flex items-center px-4 py-3.5 gap-3">
              <span className="text-white text-sm font-medium w-12">Start</span>
              <span className="text-zinc-500 text-xs flex-1">{tz}</span>
              <input
                type="date"
                value={startsDate}
                onChange={(e) => setStartsDate(e.target.value)}
                className="bg-zinc-800 text-white text-sm font-medium px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-zinc-600 w-32"
              />
              <input
                type="time"
                value={startsTime}
                onChange={(e) => setStartsTime(e.target.value)}
                className="bg-zinc-800 text-white text-sm font-medium px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-zinc-600 w-28"
              />
            </div>
            <div className="border-t border-zinc-800" />
            <div className="flex items-center px-4 py-3.5 gap-3">
              <span className="text-white text-sm font-medium w-12">End</span>
              <span className="text-zinc-500 text-xs flex-1">{tz}</span>
              <input
                type="date"
                value={endsDate}
                onChange={(e) => setEndsDate(e.target.value)}
                className="bg-zinc-800 text-white text-sm font-medium px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-zinc-600 w-32"
              />
              <input
                type="time"
                value={endsTime}
                onChange={(e) => setEndsTime(e.target.value)}
                className="bg-zinc-800 text-white text-sm font-medium px-3 py-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-zinc-600 w-28"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-zinc-900 mb-6" />

        {/* Event Details */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-4">
            <svg className="w-5 h-5 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <span className="text-white font-semibold text-base">Event Details</span>
          </div>
          <div className="bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-800 divide-y divide-zinc-800">
            <label className="flex items-center gap-3 px-4 py-3.5">
              <svg className="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <input
                type="text"
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="Location / Address"
                className="flex-1 bg-transparent text-white text-sm focus:outline-none placeholder-zinc-500"
              />
            </label>
            <label className="flex items-center gap-3 px-4 py-3.5">
              <svg className="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <input
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="Venue Name"
                className="flex-1 bg-transparent text-white text-sm focus:outline-none placeholder-zinc-500"
              />
            </label>
            <div className="flex items-center gap-3 px-4 py-3.5">
              <svg className="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <input
                type="text"
                value={agePolicy}
                onChange={(e) => setAgePolicy(e.target.value)}
                placeholder="Age policy (e.g. 18+)"
                className="flex-1 bg-transparent text-white text-sm focus:outline-none placeholder-zinc-500"
              />
            </div>
            <div className="flex items-center gap-3 px-4 py-3.5">
              <svg className="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
              </svg>
              <input
                type="text"
                value={dresscode}
                onChange={(e) => setDresscode(e.target.value)}
                placeholder="Dress code (optional)"
                className="flex-1 bg-transparent text-white text-sm focus:outline-none placeholder-zinc-500"
              />
            </div>
            <div className="flex items-center gap-3 px-4 py-3.5">
              <svg className="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              </svg>
              <div className="flex gap-2 flex-1">
                <input type="text" value={venueCity} onChange={(e) => setVenueCity(e.target.value)} placeholder="City" className="flex-1 bg-transparent text-white text-sm focus:outline-none placeholder-zinc-500 min-w-0" />
                <input type="text" value={venueState} onChange={(e) => setVenueState(e.target.value)} placeholder="State" className="w-16 bg-transparent text-white text-sm focus:outline-none placeholder-zinc-500 text-center" />
                <input type="text" value={venuePostalCode} onChange={(e) => setVenuePostalCode(e.target.value)} placeholder="ZIP" className="w-16 bg-transparent text-white text-sm focus:outline-none placeholder-zinc-500 text-center" />
              </div>
            </div>
            <div className="flex items-center gap-3 px-4 py-3.5">
              <svg className="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <select
                value={venueTimezone}
                onChange={(e) => setVenueTimezone(e.target.value)}
                className="flex-1 bg-transparent text-white text-sm focus:outline-none appearance-none"
              >
                <option value="America/New_York">Eastern (GMT-5)</option>
                <option value="America/Chicago">Central (GMT-6)</option>
                <option value="America/Denver">Mountain (GMT-7)</option>
                <option value="America/Los_Angeles">Pacific (GMT-8)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="border-t border-zinc-900 mb-6" />

        {/* Tickets */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-4">
            <svg className="w-5 h-5 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
            </svg>
            <span className="text-white font-semibold text-base flex-1">Tickets</span>
          </div>

          <div className="space-y-2 mb-3">
            {tiers.map((tier, idx) => (
              <div key={tier.id} className="bg-zinc-900 rounded-2xl border border-zinc-800 px-4 py-3.5 flex items-center gap-3">
                <input
                  type="text"
                  value={tier.name}
                  onChange={(e) => updateTier(tier.id, 'name', e.target.value)}
                  placeholder={`Tier ${idx + 1} name`}
                  className="flex-1 bg-transparent text-white text-sm font-medium focus:outline-none placeholder-zinc-500"
                />
                <div className="flex items-center gap-1">
                  <span className="text-zinc-400 text-sm">$</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={tier.price}
                    onChange={(e) => updateTier(tier.id, 'price', e.target.value)}
                    placeholder="0.00"
                    className="bg-transparent text-white text-sm font-medium focus:outline-none w-20 text-right placeholder-zinc-500"
                  />
                </div>
                {tiers.length > 1 && (
                  <button type="button" onClick={() => removeTier(tier.id)} className="text-zinc-600 hover:text-zinc-400 transition-colors ml-1">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addTier}
            className="w-full flex items-center justify-center py-3 text-zinc-500 hover:text-white transition-colors text-xl"
          >
            +
          </button>
        </div>

        {error && (
          <div className="bg-red-950/50 border border-red-900 rounded-xl px-4 py-3 mb-4">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}
      </div>

      {/* Sticky bottom "Create event" button */}
      <div className="fixed bottom-0 inset-x-0 bg-gradient-to-t from-black via-black/90 to-transparent pt-6 pb-6 px-5">
        <button
          type="submit"
          disabled={pending || uploading}
          className="w-full bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-white font-semibold py-4 rounded-2xl text-sm uppercase tracking-wider transition-colors"
        >
          {pending ? 'Creating…' : 'Create event'}
        </button>
      </div>
    </form>
  )
}
