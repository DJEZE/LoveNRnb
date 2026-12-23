'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { MultiImageUpload } from '@/components/admin/MultiImageUpload'
import { DEFAULT_TICKET_KIND, TICKET_KIND_LABELS, TICKET_KINDS, longDescriptionError, parseInventoryCap, shortDescriptionError, type TicketKindName } from '@/lib/admin/tickets'
import { founderConfirmedAfter } from '@/lib/admin/event-form'
import { EventDescriptionFields } from '@/components/admin/EventDescriptionFields'
import { AgeChoice } from '@/components/admin/AgeChoice'
import { AddressSuggest } from '@/components/admin/AddressSuggest'
import type { PlaceAddress } from '@/lib/places'
import { formatAgePolicy, type AgeMinimum } from '@/lib/tickets/age'
import { legacyBrandForHosts } from '@/lib/hosts/label'
import { ReorderableGroupList } from '@/components/admin/ReorderableGroupList'
import { SpotifyTrackField } from '@/components/admin/SpotifyTrackField'
import { parseSpotifyTrackUrl } from '@/lib/spotify'
import { EVENT_TIME_ZONE, zonedLocalToUtc } from '@/lib/tickets/zoned-time'

function timezoneForState(state: string): string | null {
  const code = state.trim().toUpperCase()
  const eastern = ['CT', 'DE', 'DC', 'FL', 'GA', 'ME', 'MD', 'MA', 'NH', 'NJ', 'NY', 'NC', 'OH', 'PA', 'RI', 'SC', 'VT', 'VA', 'WV']
  const central = ['AL', 'AR', 'IL', 'IA', 'KS', 'KY', 'LA', 'MN', 'MS', 'MO', 'OK', 'TN', 'TX', 'WI']
  const mountain = ['AZ', 'CO', 'ID', 'MT', 'NM', 'UT', 'WY']
  const pacific = ['CA', 'NV', 'OR', 'WA']
  if (eastern.includes(code)) return 'America/New_York'
  if (central.includes(code)) return 'America/Chicago'
  if (mountain.includes(code)) return 'America/Denver'
  if (pacific.includes(code)) return 'America/Los_Angeles'
  return null
}

type DraftGroup = { id: string; name: string }
type Tier = { id: string; name: string; price: string; cap: string; kind: TicketKindName; groupId: string }

export default function NewEventPage() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [images, setImages] = useState<string[]>([])
  const [brand, setBrand] = useState<'lovenrnb' | 'offthewall' | 'collab'>('lovenrnb')
  // Hosted by: every host from Admin → Event hosts. Empty list = host SQL not run, so the old Brand picker shows.
  const [hostList, setHostList] = useState<{ id: string; slug: string; name: string; active: boolean }[]>([])
  const [primaryHost, setPrimaryHost] = useState('')
  const [coHosts, setCoHosts] = useState<string[]>([])
  useEffect(() => {
    void fetch('/api/admin/hosts').then(async (r) => {
      if (!r.ok) return
      const d = (await r.json()) as { hosts: { id: string; slug: string; name: string; active: boolean }[] }
      setHostList(d.hosts.filter((h) => h.active))
    }).catch(() => null)
  }, [])
  const useHosts = hostList.length > 0
  const hostSlugs = [primaryHost, ...coHosts].map((id) => hostList.find((h) => h.id === id)?.slug).filter((x): x is string => !!x)
  const effectiveBrand = useHosts ? legacyBrandForHosts(hostSlugs) : brand
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [longDescription, setLongDescription] = useState('')
  const [spotifyTrackUrl, setSpotifyTrackUrl] = useState('')
  const [spotifyError, setSpotifyError] = useState<string | null>(null)
  const [startsDate, setStartsDate] = useState('')
  const [startsTime, setStartsTime] = useState('')
  const [endsDate, setEndsDate] = useState('')
  const [endsTime, setEndsTime] = useState('')
  const [age, setAge] = useState<AgeMinimum>(21)
  const [venueName, setVenueName] = useState('')
  const [venueAddress, setVenueAddress] = useState('')
  const [venueCity, setVenueCity] = useState('')
  const [venueState, setVenueState] = useState('')
  const [venuePostalCode, setVenuePostalCode] = useState('')
  const [venueTimezone, setVenueTimezone] = useState('America/Chicago')
  const [groups, setGroups] = useState<DraftGroup[]>([])
  const [groupName, setGroupName] = useState('')
  const [tiers, setTiers] = useState<Tier[]>([{ id: '1', name: 'General Admission', price: '', cap: '', kind: DEFAULT_TICKET_KIND, groupId: '' }])

  function addTier() {
    setTiers((t) => [...t, { id: String(Date.now()), name: '', price: '', cap: '', kind: DEFAULT_TICKET_KIND, groupId: '' }])
  }

  function updateTier(id: string, field: 'name' | 'price' | 'cap' | 'kind' | 'groupId', value: string) {
    setTiers((ts) => ts.map((tier) => {
      if (tier.id !== id) return tier
      if (field === 'kind') {
        const kind = (TICKET_KINDS as readonly string[]).includes(value) ? value as TicketKindName : tier.kind
        return { ...tier, kind }
      }
      return { ...tier, [field]: value }
    }))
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
    if (!venueName.trim() || !venueAddress.trim() || !venueCity.trim() || !venueState.trim() || !venuePostalCode.trim()) {
      setError('Venue name, street address, city, state, and ZIP code are required.')
      return
    }
    const startedTiers = tiers.filter((tier) => tier.name.trim() || tier.price.trim() || tier.cap.trim())
    const tierReady = (tier: Tier) => tier.name.trim().length > 0 && tier.price.trim().length > 0 && Number.isFinite(Number(tier.price)) && Number(tier.price) >= 0 && parseInventoryCap(tier.cap) !== null
    if (startedTiers.length === 0 || startedTiers.some((tier) => !tierReady(tier))) {
      setError('Each ticket tier needs a name, a price, and a capacity (a whole number of at least 1).')
      return
    }
    const copyError = shortDescriptionError(description) ?? longDescriptionError(longDescription)
    if (copyError) { setError(copyError); return }
    const spotify = parseSpotifyTrackUrl(spotifyTrackUrl)
    if (!spotify.ok) {
      setSpotifyError(spotify.error)
      setError(spotify.error)
      return
    }
    const startsAt = zonedLocalToUtc(`${startsDate}T${startsTime}`, EVENT_TIME_ZONE)
    if (!startsAt) { setError('Enter a valid start date and time.'); return }
    let endsAt: Date | null = null
    if (endsDate || endsTime) {
      if (!endsDate || !endsTime) { setError('Enter both an end date and an end time, or leave both empty.'); return }
      endsAt = zonedLocalToUtc(`${endsDate}T${endsTime}`, EVENT_TIME_ZONE)
      if (!endsAt) { setError('Enter a valid end date and time.'); return }
    }
    const tierCaps = new Map<string, number>()
    for (const tier of startedTiers) {
      const inventoryCap = parseInventoryCap(tier.cap)
      if (inventoryCap === null) {
        setError('Each ticket tier needs a capacity, as a whole number of at least 1.')
        return
      }
      tierCaps.set(tier.id, inventoryCap)
    }

    if (useHosts && !primaryHost) { setError('Pick who the event is hosted by'); return }
    setPending(true)
    setError(null)

    try {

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
          longDescription: longDescription.trim(),
          ageMinimum: age,
          agePolicy: formatAgePolicy(age),
          startsAt: startsAt.toISOString(),
          doorsAt: startsAt.toISOString(),
          endsAt: endsAt?.toISOString() ?? null,
          heroImageUrl: images[0] ?? null,
          flyerUrl: images.length > 1 ? JSON.stringify(images.slice(1)) : null,
          brand: effectiveBrand,
          spotifyTrackUrl: spotify.url,
          status: 'draft',
          salesMode: 'onsale',
          // Image uploads cannot check this. Only a direct click can.
          confirmation: founderConfirmedAfter(false, 'upload', true) ? 'founder_confirmed' : 'unconfirmed',
          feeMode: 'all_in',
        }),
      })
      const eventBody = await eventRes.json().catch(() => ({})) as { id?: string; error?: string }
      if (!eventRes.ok || !eventBody.id) { setError(eventBody.error ?? 'Could not create event'); setPending(false); return }

      const groupIds = new Map<string, string>()
      for (let index = 0; index < groups.length; index += 1) {
        const group = groups[index]
        const groupRes = await fetch('/api/admin/ticket-groups', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ eventId: eventBody.id, name: group.name, sortOrder: index }),
        })
        const groupBody = await groupRes.json().catch(() => ({})) as { id?: string; error?: string }
        if (!groupRes.ok || !groupBody.id) {
          setError(groupBody.error ?? 'Could not create a ticket group')
          setPending(false)
          return
        }
        groupIds.set(group.id, groupBody.id)
      }

      const createdTierIds: string[] = []
      for (const tier of startedTiers) {
        const inventoryCap = tierCaps.get(tier.id)
        if (inventoryCap === undefined) throw new Error('Missing tier capacity')
        const tierRes = await fetch('/api/admin/ticket-types', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            eventId: eventBody.id,
            name: tier.name.trim(),
            kind: tier.kind,
            priceCents: Math.round(Number(tier.price) * 100),
            inventoryCap,
            admits: 1,
            groupId: tier.groupId ? groupIds.get(tier.groupId) ?? null : null,
            minPerOrder: 1,
            maxPerOrder: 8,
            visibility: 'public',
          }),
        })
        const tierBody = await tierRes.json().catch(() => ({})) as { id?: string; error?: string }
        if (!tierRes.ok || !tierBody.id) {
          for (const tierId of createdTierIds) {
            await fetch(`/api/admin/ticket-types/${tierId}`, { method: 'DELETE' }).catch(() => null)
          }
          const removed = await fetch(`/api/admin/events/${eventBody.id}`, { method: 'DELETE' })
          const reason = tierBody.error ?? `Could not create the “${tier.name.trim()}” tier.`
          setError(removed.ok
            ? `${reason} The event was not saved.`
            : `${reason} The unfinished event is still in the events list. Delete it before trying again.`)
          setPending(false)
          return
        }
        createdTierIds.push(tierBody.id)
      }

      if (useHosts && primaryHost) {
        await fetch(`/api/admin/events/${eventBody.id}/hosts`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ primaryId: primaryHost, cohostIds: coHosts }),
        }).catch(() => null)
      }

      router.push(`/admin/events/${eventBody.id}`)
    } catch {
      setError('Request failed')
      setPending(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="bg-black min-h-screen pb-64 md:pb-40">

      <div className="px-5 pt-6">
        <MultiImageUpload images={images} onChange={setImages} onUploading={setUploading} />
      </div>

      {/* Full-bleed hero — first uploaded image */}
      <div className="relative h-64 bg-zinc-950 overflow-hidden">
        {images[0] ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={images[0]} alt="" className="w-full h-full object-cover object-top" />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
          </>
        ) : (
          <>
            <svg className="w-full h-full" viewBox="0 0 400 256" preserveAspectRatio="xMidYMid slice">
              <defs>
                <radialGradient id="glow" cx="50%" cy="50%" r="60%">
                  <stop offset="0%" stopColor="#444" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#000" stopOpacity="1" />
                </radialGradient>
              </defs>
              {Array.from({ length: 12 }, (_, i) => {
                const y = (i / 11) * 256
                const spread = 1 + Math.abs(y - 128) / 60
                return <line key={`h${i}`} x1={200 - 400 * spread} y1={y} x2={200 + 400 * spread} y2={y} stroke="#334" strokeWidth="0.6" />
              })}
              {Array.from({ length: 16 }, (_, i) => {
                const x = (i / 15) * 400
                return <line key={`v${i}`} x1={200} y1={128} x2={x} y2={i < 8 ? 0 : 256} stroke="#334" strokeWidth="0.6" />
              })}
              <rect width="400" height="256" fill="url(#glow)" />
            </svg>
          </>
        )}
      </div>

      <div className="px-5 py-6 space-y-0">

        {/* Event name */}
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My Event Name"
          className="w-full bg-transparent text-zinc-400 placeholder-zinc-600 text-3xl font-bold leading-tight focus:outline-none focus:text-white mb-5"
        />

        <EventDescriptionFields
          description={description}
          longDescription={longDescription}
          onDescriptionChange={setDescription}
          onLongDescriptionChange={setLongDescription}
          variant="create"
        />

        <SpotifyTrackField
          variant="create"
          value={spotifyTrackUrl}
          error={spotifyError}
          onChange={(next) => {
            setSpotifyTrackUrl(next)
            if (parseSpotifyTrackUrl(next).ok) setSpotifyError(null)
          }}
        />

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
              <span className="text-zinc-500 text-xs flex-1">Central</span>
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
              <span className="text-zinc-500 text-xs flex-1">Central</span>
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
            <label className="block px-4 py-3" htmlFor="venue-name">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-1">Venue name *</span>
              <input
                id="venue-name"
                type="text"
                required
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="The Example Hall"
                autoComplete="organization"
                className="w-full bg-transparent text-white text-sm focus:outline-none placeholder-zinc-600"
              />
            </label>
            <label className="block px-4 py-3" htmlFor="venue-address">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-1">Street address *</span>
              <AddressSuggest
                value={venueAddress}
                onChange={setVenueAddress}
                onPick={(place: PlaceAddress) => {
                  if (place.address) setVenueAddress(place.address)
                  if (place.city) setVenueCity(place.city)
                  if (place.state) setVenueState(place.state)
                  if (place.postalCode) setVenuePostalCode(place.postalCode)
                  if (place.name) setVenueName((current) => current.trim() ? current : place.name)
                  const zone = timezoneForState(place.state)
                  if (zone) setVenueTimezone(zone)
                }}
              />
            </label>
            <div className="px-4 py-3.5">
              <AgeChoice value={age} onChange={setAge} />
            </div>
            <div className="grid grid-cols-2 gap-3 px-4 py-3">
              <label className="block min-w-0" htmlFor="venue-city">
                <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-1">City *</span>
                <input id="venue-city" type="text" required value={venueCity} onChange={(e) => setVenueCity(e.target.value)} placeholder="Houston" autoComplete="address-level2" className="w-full bg-transparent text-white text-sm focus:outline-none placeholder-zinc-600" />
              </label>
              <label className="block min-w-0" htmlFor="venue-state">
                <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-1">State *</span>
                <input id="venue-state" type="text" required value={venueState} onChange={(e) => setVenueState(e.target.value)} placeholder="TX" autoComplete="address-level1" className="w-full bg-transparent text-white text-sm focus:outline-none placeholder-zinc-600" />
              </label>
            </div>
            <label className="block px-4 py-3" htmlFor="venue-zip">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-1">ZIP code *</span>
              <input id="venue-zip" type="text" required inputMode="numeric" autoComplete="postal-code" value={venuePostalCode} onChange={(e) => setVenuePostalCode(e.target.value)} placeholder="77002" className="w-full bg-transparent text-white text-sm focus:outline-none placeholder-zinc-600" />
            </label>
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
            {useHosts ? (
              <div className="px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="text-zinc-500 text-sm w-20 shrink-0">Hosted by</span>
                  <select
                    value={primaryHost}
                    onChange={(e) => { setPrimaryHost(e.target.value); setCoHosts((c) => c.filter((x) => x !== e.target.value)) }}
                    className="flex-1 bg-transparent text-white text-sm focus:outline-none appearance-none"
                  >
                    <option value="">Pick a host</option>
                    {hostList.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                  </select>
                </div>
                {primaryHost ? (
                  <div className="mt-3">
                    <p className="text-zinc-500 text-xs mb-2">Collab? Add the other brands:</p>
                    <div className="flex flex-wrap gap-2">
                      {hostList.filter((h) => h.id !== primaryHost).map((h) => {
                        const on = coHosts.includes(h.id)
                        return (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => setCoHosts((c) => (on ? c.filter((x) => x !== h.id) : [...c, h.id]))}
                            className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-white bg-white text-black' : 'border-zinc-700 text-zinc-300'}`}
                          >
                            {h.name}
                          </button>
                        )
                      })}
                    </div>
                    <p className="text-zinc-400 text-xs mt-3">
                      Customers see: <span className="text-white">Hosted by {[primaryHost, ...coHosts].map((id) => hostList.find((h) => h.id === id)?.name).filter(Boolean).join(' x ')}</span>
                    </p>
                  </div>
                ) : null}
              </div>
            ) : (
            <div className="flex items-center gap-3 px-4 py-3.5">
              <svg className="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a2 2 0 012-2z" />
              </svg>
              <span className="text-zinc-500 text-sm w-14 shrink-0">Brand</span>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value as 'lovenrnb' | 'offthewall' | 'collab')}
                className="flex-1 bg-transparent text-white text-sm focus:outline-none appearance-none"
              >
                <option value="lovenrnb">LoveNRnB</option>
                <option value="offthewall">OffTheWall</option>
                <option value="collab">Collab (both)</option>
              </select>
            </div>
            )}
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

          <div className="mb-4 space-y-2">
            <p className="text-sm text-white font-medium">Ticket groups</p>
            <p className="text-xs text-zinc-500">This order is how groups show on the event page. Inside a group, the cheapest ticket is listed first.</p>
            <div className="flex gap-2">
              <input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name"
                aria-label="New group name"
                className="flex-1 bg-zinc-900 border border-zinc-800 text-white px-3 py-2 text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const name = groupName.trim()
                  if (!name) return
                  setGroups((current) => [...current, { id: String(Date.now()), name }])
                  setGroupName('')
                }}
                className="text-xs uppercase tracking-wider text-white border border-zinc-700 px-3"
              >
                Add group
              </button>
            </div>
            <ReorderableGroupList
              groups={groups}
              label={(group) => group.name}
              onReorder={setGroups}
              renderGroup={(group) => <p className="flex min-h-11 items-center text-sm text-white">{group.name}</p>}
            />
          </div>
          <div className="space-y-2 mb-3">
            {tiers.map((tier, idx) => (
              <div key={tier.id} className="bg-zinc-900 rounded-2xl border border-zinc-800 px-4 py-3.5 space-y-2">
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={tier.name}
                    onChange={(e) => updateTier(tier.id, 'name', e.target.value)}
                    placeholder={`Tier ${idx + 1} name`}
                    aria-label={`Tier ${idx + 1} name`}
                    className="flex-1 bg-transparent text-white text-sm font-medium focus:outline-none placeholder-zinc-500 min-w-0"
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
                      aria-label={`Tier ${idx + 1} price`}
                      className="bg-transparent text-white text-sm font-medium focus:outline-none w-20 text-right placeholder-zinc-500"
                    />
                  </div>
                  {tiers.length > 1 && (
                    <button type="button" onClick={() => removeTier(tier.id)} aria-label={`Remove tier ${idx + 1}`} className="text-zinc-600 hover:text-zinc-400 transition-colors ml-1">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
                <label className="flex items-center gap-2" htmlFor={`tier-${tier.id}-capacity`}>
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500 w-16 shrink-0">Capacity *</span>
                  <input
                    id={`tier-${tier.id}-capacity`}
                    type="number"
                    required
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={tier.cap}
                    onChange={(e) => updateTier(tier.id, 'cap', e.target.value)}
                    placeholder="100"
                    aria-label={`Tier ${idx + 1} capacity`}
                    className="w-24 bg-transparent text-white text-sm focus:outline-none placeholder-zinc-600"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500 w-10 shrink-0">Kind</span>
                  <select
                    aria-label={`Tier ${idx + 1} kind`}
                    value={tier.kind}
                    onChange={(e) => updateTier(tier.id, 'kind', e.target.value)}
                    className="flex-1 bg-transparent text-white text-sm focus:outline-none"
                  >
                    {TICKET_KINDS.map((kind) => (
                      <option key={kind} value={kind}>{TICKET_KIND_LABELS[kind]}</option>
                    ))}
                  </select>
                </label>
                {groups.length > 0 && (
                  <label className="flex items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-zinc-500 w-10 shrink-0">Group</span>
                    <select
                      aria-label={`Tier ${idx + 1} group`}
                      value={tier.groupId}
                      onChange={(e) => updateTier(tier.id, 'groupId', e.target.value)}
                      className="flex-1 bg-transparent text-white text-sm focus:outline-none"
                    >
                      <option value="">Ungrouped</option>
                      {groups.map((group) => (
                        <option key={group.id} value={group.id}>{group.name}</option>
                      ))}
                    </select>
                  </label>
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

      </div>

      <div className="fixed inset-x-0 z-40 bottom-24 md:bottom-0 bg-gradient-to-t from-black via-black to-transparent px-5 pt-3 pb-3 md:pb-6">
        {error && (
          <p className="text-red-400 text-sm mb-2" role="alert">{error}</p>
        )}
        <button
          id="create-event"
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
