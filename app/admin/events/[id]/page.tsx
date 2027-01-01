'use client'

import { DoorStaffManager } from '@/components/admin/DoorStaffManager'
import { Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { EventHostsEditor } from '@/components/admin/EventHostsEditor'
import { TABLE_GUESTS, parseBundleSize } from '@/lib/tickets/bundle'
import { formatCents } from '@/lib/tickets/money'
import { GENDER_LABELS, type BuyerGender } from '@/lib/tickets/buyer'
import { MultiImageUpload } from '@/components/admin/MultiImageUpload'
import { LineupEditor } from '@/components/admin/LineupEditor'
import { ReorderableGroupList } from '@/components/admin/ReorderableGroupList'
import { DEFAULT_TICKET_KIND, TICKET_KIND_LABELS, TICKET_KINDS, longDescriptionError, optionalText, packPriceLine, parseInventoryCap, peoplePerPrice, priceBoxCents, priceBoxValue, shortDescriptionError } from '@/lib/admin/tickets'
import { EventDescriptionFields } from '@/components/admin/EventDescriptionFields'
import { AgeChoice } from '@/components/admin/AgeChoice'
import { ageMinimumFromStored, type AgeMinimum } from '@/lib/tickets/age'
import { utcToZonedInput, zonedLocalToUtc } from '@/lib/tickets/zoned-time'
import { SpotifyTrackField } from '@/components/admin/SpotifyTrackField'
import { parseSpotifyTrackUrl } from '@/lib/spotify'
import { publicEventUrl } from '@/lib/tickets/public-url'
import { PromoCodesPanel } from '@/components/admin/PromoCodesPanel'
import { autoReleaseProblem, shownVisibility, type ReleaseTier } from '@/lib/tickets/visibility'
import { ScanRestrictionFields, emptyScanDraft, scanDraftFrom, scanDraftPayload, type ScanRestrictionSaved } from '@/components/admin/ScanRestrictionFields'

type Tier = {
  id: string
  name: string
  priceCents: number
  currency: string
  admits: number
  bundleSize?: number
  isTable: boolean
  soldCount: number
  inventoryCap: number
  isActive: boolean
  visibility: string
  sortOrder: number
  groupId: string | null
  description?: string | null
  minPerOrder?: number
  maxPerOrder?: number
  maxPerPerson?: number | null
  scanRestriction?: ScanRestrictionSaved
  autoRelease?: boolean
} & ReleaseTier

type TicketGroupRow = {
  id: string
  name: string
  description: string | null
  sortOrder: number
  isHidden: boolean
}

type Order = {
  id: string
  publicNumber: string
  name: string
  email: string
  phone: string | null
  buyerPhone: string | null
  buyerGender: BuyerGender | null
  status: string
  totalCents: number
  createdAt: string
  items?: { quantity: number; admits: number; ticketType: { name: string } }[]
}

type Analytics = {
  pageVisits?: number
  visitsByLink?: { ref: string; views: number }[]
  ticketsSold: number
  totalAdmissions: number
  grossRevenueCents: number
  ticketRevenueCents: number
  ticketingFeesCents: number
  taxCents: number
  grossCollectedCents: number
  refundedCents: number
  checkIns: number
  remainingCapacity: number
  byTier: {
    id: string; name: string; sold: number; capacity: number; remaining: number; checkedIn: number
    issued?: number; unredeemed?: number; expiredUnused?: number; expiredAttempts?: number; notOpenAttempts?: number; overrides?: number; restricted?: boolean
  }[]
  sales?: {
    door: { orders: number; tickets: number; revenueCents: number }
    online: { orders: number; tickets: number; revenueCents: number }
    staff: { email: string; checkIns: number; doorOrders: number; doorTickets: number; doorRevenueCents: number }[]
  }
}

type Event = {
  id: string
  name: string
  slug: string
  description: string
  longDescription?: string | null
  status: string
  salesMode: string
  startsAt: string
  doorsAt: string
  endsAt?: string | null
  agePolicy: string
  ageMinimum?: number
  heroImageUrl: string | null
  flyerUrl: string | null
  admissionCap: number | null
  confirmation: string
  venue: { name: string; city: string; state: string; timezone?: string } | null
  scanCutoffAt?: string | null
  scanOpensAt?: string | null
  ticketTypes: Tier[]
  ticketGroups?: TicketGroupRow[]
  performers?: { id: string; name: string; role: string; photoUrl: string | null; linkUrl: string | null; sortOrder: number }[]
  spotifyTrackUrl?: string | null
  showGuestlist?: boolean
}

type Tab = 'details' | 'tickets' | 'orders' | 'analytics' | 'checkin' | 'promos' | 'staff'

export default function AdminEventPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-zinc-400">Loading…</div>}>
      <AdminEventScreen />
    </Suspense>
  )
}

function AdminEventScreen() {
  const { id } = useParams() as { id: string }
  const router = useRouter()
  const searchParams = useSearchParams()
  const [tab, setTab] = useState<Tab>(() => { const t = searchParams.get('tab'); return t === 'promos' || t === 'analytics' || t === 'staff' ? t : 'details' })
  const [event, setEvent] = useState<Event | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/admin/events/${id}`)
      .then((r) => r.json())
      .then((data: Event) => { setEvent(data); setLoading(false) })
      .catch(() => { setError('Failed to load event'); setLoading(false) })
  }, [id])

  useEffect(() => {
    if (tab === 'orders' && orders.length === 0) {
      fetch(`/api/admin/orders?eventId=${id}`)
        .then((r) => r.json())
        .then((data: Order[]) => setOrders(data))
        .catch(() => {})
    }
    if (tab === 'analytics' && !analytics) {
      fetch(`/api/admin/analytics/${id}`)
        .then((r) => r.json())
        .then((data: Analytics) => setAnalytics(data))
        .catch(() => {})
    }
  }, [tab, id, orders.length, analytics])

  if (loading) return <div className="p-8 text-zinc-400 text-sm">Loading…</div>
  if (error || !event) return <div className="p-8 text-red-400 text-sm">{error ?? 'Not found'}</div>

  const TABS: { key: Tab; label: string }[] = [
    { key: 'details', label: 'Details' },
    { key: 'tickets', label: 'Tickets' },
    { key: 'promos', label: 'Promo codes' },
    { key: 'orders', label: 'Orders' },
    { key: 'analytics', label: 'Analytics' },
    { key: 'checkin', label: 'Check-In' },
    { key: 'staff', label: 'Door staff' },
  ]

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Link href="/admin/events" className="text-zinc-500 text-sm hover:text-white">← Events</Link>
        <h1 className="text-lg md:text-xl font-bold text-white basis-full md:basis-auto md:flex-1">{event.name}</h1>
        <Link
          href={`/admin/events/${id}/orders`}
          className="inline-flex min-h-11 items-center bg-white px-3 text-sm font-semibold text-black"
        >
          Door orders
        </Link>
        <StatusBadge status={event.status} />
        {event.status === 'published' && event.confirmation !== 'founder_confirmed' && (
          <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-amber-900/40 text-amber-300 border border-amber-800">
            Not on the public page
          </span>
        )}
        <EventLinks event={event} />
        <PublishButton event={event} onPublished={(updated) => setEvent(updated)} />
        <DeleteEventButton eventId={id} eventName={event.name} onDeleted={() => router.push('/admin/events')} />
      </div>

      <div className="flex gap-0 border-b border-zinc-800 mb-6 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm border-b-2 transition-colors ${
              tab === t.key
                ? 'border-[#CC0000] text-white'
                : 'border-transparent text-zinc-500 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'details' && (
        <>
          <DetailsTab event={event} onSaved={setEvent} />
          <EventHostsEditor eventId={id} />
          <LineupEditor eventId={id} initial={event.performers ?? []} />
        </>
      )}
      {tab === 'tickets' && (
        <TicketsTab
          eventId={id}
          tiers={event.ticketTypes}
          groups={event.ticketGroups ?? []}
          timeZone={event.venue?.timezone ?? 'America/Chicago'}
          onReload={async () => {
            const data = await fetch(`/api/admin/events/${id}`).then((r) => r.json()) as Event
            setEvent(data)
          }}
        />
      )}
      {tab === 'orders' && <OrdersTab orders={orders} />}
      {tab === 'analytics' && <AnalyticsTab analytics={analytics} />}
      {tab === 'checkin' && <CheckInTab />}
      {tab === 'staff' && (
        <div className="max-w-2xl">
          <p className="text-sm text-zinc-400">
            Add the email this person uses to sign in to the app. They only see Door mode, where they can scan tickets for this event. They never see sales, orders, money or the Admin portal.
          </p>
          <DoorStaffManager forEventId={event.id} />
        </div>
      )}
      {tab === 'promos' && (
        <PromoCodesPanel eventId={id} timeZone={event.venue?.timezone ?? 'America/Chicago'} />
      )}
    </div>
  )
}

const headerActionClass = 'inline-flex items-center whitespace-nowrap border border-zinc-600 px-3 py-2 text-xs uppercase tracking-wider text-zinc-400 transition-colors hover:border-white hover:text-white'

function EventLinks({ event }: { event: Event }) {
  const onPublicPage = event.status === 'published' && event.confirmation === 'founder_confirmed'
  if (!onPublicPage) {
    return (
      <a href={`/e/${event.slug}/preview`} target="_blank" rel="noopener noreferrer" className={headerActionClass}>
        Preview
      </a>
    )
  }
  return (
    <>
      <a href={`/e/${event.slug}`} target="_blank" rel="noopener noreferrer" className={headerActionClass}>
        View page
      </a>
      <CopyEventLink slug={event.slug} />
    </>
  )
}

async function writeClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through. Some mobile browsers reject the async clipboard API.
    }
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

function CopyEventLink({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function onCopy() {
    const ok = await writeClipboard(publicEventUrl(slug, window.location.origin))
    if (ok) setCopied(true)
  }

  return (
    <button type="button" onClick={() => void onCopy()} className={headerActionClass} aria-live="polite">
      {copied ? 'Copied' : 'Copy link'}
    </button>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${
      status === 'published' ? 'bg-green-900/50 text-green-400 border border-green-800' : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
    }`}>
      {status}
    </span>
  )
}

function PublishButton({ event, onPublished }: { event: Event; onPublished: (e: Event) => void }) {
  const [pending, setPending] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const live = event.status === 'published' && event.confirmation === 'founder_confirmed'

  async function toggle() {
    setPending(true)
    setErr(null)
    const action = live ? 'unpublish' : 'publish'
    const res = await fetch(`/api/admin/events/${event.id}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    const body = await res.json().catch(() => ({})) as Event & { error?: string }
    if (res.ok) onPublished(body)
    else setErr(body.error ?? 'Could not publish')
    setPending(false)
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        onClick={toggle}
        disabled={pending}
        className={`px-4 py-2 text-xs uppercase tracking-wider transition-colors disabled:opacity-40 ${
          live
            ? 'border border-zinc-600 text-zinc-400 hover:text-white hover:border-white'
            : 'bg-[#CC0000] text-white hover:bg-red-700'
        }`}
      >
        {pending ? '…' : live ? 'Unpublish' : 'Publish'}
      </button>
      {err && <p className="max-w-xs text-xs text-red-400">{err}</p>}
    </div>
  )
}

function DeleteEventButton({ eventId, eventName, onDeleted }: { eventId: string; eventName: string; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function doDelete() {
    setPending(true)
    const res = await fetch(`/api/admin/events/${eventId}`, { method: 'DELETE' })
    if (res.ok) {
      onDeleted()
    } else {
      const body = await res.json().catch(() => ({})) as { error?: string }
      setErr(body.error ?? 'Could not delete event')
      setPending(false)
      setConfirming(false)
    }
  }

  if (!confirming) {
    return (
      <button
        onClick={() => setConfirming(true)}
        className="border border-zinc-700 text-zinc-500 hover:text-red-400 hover:border-red-800 text-xs px-3 py-2 rounded transition-colors"
      >
        Delete
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2 bg-zinc-900 border border-red-900 rounded px-3 py-1.5">
      <span className="text-red-400 text-xs">Delete &ldquo;{eventName}&rdquo;?</span>
      <button onClick={doDelete} disabled={pending} className="text-red-400 hover:text-red-300 text-xs font-semibold disabled:opacity-40">
        {pending ? '…' : 'Yes, delete'}
      </button>
      <button onClick={() => setConfirming(false)} className="text-zinc-500 hover:text-white text-xs">Cancel</button>
      {err && <span className="text-red-400 text-xs">{err}</span>}
    </div>
  )
}

function parseImages(event: Event): string[] {
  const urls: string[] = []
  if (event.heroImageUrl) urls.push(event.heroImageUrl)
  if (event.flyerUrl) {
    try {
      const extra = JSON.parse(event.flyerUrl) as unknown
      if (Array.isArray(extra)) urls.push(...(extra as string[]))
    } catch { /* stored as single URL — ignore */ }
  }
  return urls
}

function DetailsTab({ event, onSaved }: { event: Event; onSaved: (e: Event) => void }) {
  const [form, setForm] = useState({
    name: event.name,
    description: event.description,
    longDescription: event.longDescription ?? '',
    admissionCap: event.admissionCap?.toString() ?? '',
  })
  const [spotifyTrackUrl, setSpotifyTrackUrl] = useState(event.spotifyTrackUrl ?? '')
  const [showGuestlist, setShowGuestlist] = useState(event.showGuestlist !== false)
  const [spotifyError, setSpotifyError] = useState<string | null>(null)
  const [age, setAge] = useState<AgeMinimum>(ageMinimumFromStored(event.ageMinimum ?? event.agePolicy))
  const zone = event.venue?.timezone ?? 'America/Chicago'
  const [startsLocal, setStartsLocal] = useState(utcToZonedInput(new Date(event.startsAt), zone))
  const [doorsLocal, setDoorsLocal] = useState(event.doorsAt ? utcToZonedInput(new Date(event.doorsAt), zone) : '')
  const [endsLocal, setEndsLocal] = useState(event.endsAt ? utcToZonedInput(new Date(event.endsAt), zone) : '')
  const [cutoffLocal, setCutoffLocal] = useState(event.scanCutoffAt ? utcToZonedInput(new Date(event.scanCutoffAt), zone) : '')
  const [opensLocal, setOpensLocal] = useState(event.scanOpensAt ? utcToZonedInput(new Date(event.scanOpensAt), zone) : '')
  const [images, setImages] = useState<string[]>(() => parseImages(event))
  const [pending, setPending] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const copyError = shortDescriptionError(form.description) ?? longDescriptionError(form.longDescription)
    if (copyError) { setMsg(copyError); return }
    setPending(true)
    setMsg(null)
    const spotify = parseSpotifyTrackUrl(spotifyTrackUrl)
    if (!spotify.ok) {
      setSpotifyError(spotify.error)
      setMsg(spotify.error)
      setPending(false)
      setTimeout(() => setMsg(null), 3000)
      return
    }
    const startsUtc = startsLocal ? zonedLocalToUtc(startsLocal, zone) : null
    const doorsUtc = doorsLocal ? zonedLocalToUtc(doorsLocal, zone) : null
    if (!startsUtc || (doorsLocal && !doorsUtc)) {
      setMsg('Enter a valid start and doors time.')
      setPending(false)
      return
    }
    // Only send times that actually changed, so saving other fields never moves the event.
    const timePatch: { startsAt?: string; doorsAt?: string } = {}
    if (startsUtc.getTime() !== new Date(event.startsAt).getTime()) timePatch.startsAt = startsUtc.toISOString()
    if (doorsUtc && doorsUtc.getTime() !== new Date(event.doorsAt).getTime()) timePatch.doorsAt = doorsUtc.toISOString()
    const endsUtc = endsLocal ? zonedLocalToUtc(endsLocal, zone) : null
    if (endsLocal && !endsUtc) {
      setMsg('Enter a valid end time.')
      setPending(false)
      return
    }
    const endsChanged = (endsUtc?.getTime() ?? null) !== (event.endsAt ? new Date(event.endsAt).getTime() : null)
    const [cover, ...extras] = images
    const res = await fetch(`/api/admin/events/${event.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        ...timePatch,
        ...(endsChanged ? { endsAt: endsUtc ? endsUtc.toISOString() : null } : {}),
        description: form.description,
        longDescription: form.longDescription,
        ageMinimum: age,
        scanCutoffAt: cutoffLocal ? zonedLocalToUtc(cutoffLocal, zone)?.toISOString() ?? null : null,
        scanOpensAt: opensLocal ? zonedLocalToUtc(opensLocal, zone)?.toISOString() ?? null : null,
        heroImageUrl: cover ?? null,
        flyerUrl: extras.length > 0 ? JSON.stringify(extras) : null,
        spotifyTrackUrl: spotify.url,
        admissionCap: form.admissionCap ? Number(form.admissionCap) : null,
        showGuestlist,
      }),
    })
    const body = await res.json().catch(() => ({})) as Event & { error?: string }
    if (res.ok) { onSaved(body); setMsg('Saved') }
    else setMsg(body.error ?? 'Save failed')
    setPending(false)
    setTimeout(() => setMsg(null), 3000)
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 max-w-xl">
      <MultiImageUpload images={images} onChange={setImages} />
      <Field label="Event name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
      <div className="space-y-2 border border-zinc-800 p-3">
        <p className="text-xs uppercase tracking-wider text-zinc-400">Event time ({zone})</p>
        <label className="block text-xs text-zinc-400">Starts
          <input type="datetime-local" value={startsLocal} onChange={(e) => setStartsLocal(e.target.value)} required className="mt-1 w-full bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm text-white" />
        </label>
        <label className="block text-xs text-zinc-400">Ends
          <input type="datetime-local" value={endsLocal} onChange={(e) => setEndsLocal(e.target.value)} className="mt-1 w-full bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm text-white" />
        </label>
        <label className="block text-xs text-zinc-400">Doors open
          <input type="datetime-local" value={doorsLocal} onChange={(e) => setDoorsLocal(e.target.value)} className="mt-1 w-full bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm text-white" />
        </label>
      </div>
      <EventDescriptionFields
        description={form.description}
        longDescription={form.longDescription}
        onDescriptionChange={(value) => setForm({ ...form, description: value })}
        onLongDescriptionChange={(value) => setForm({ ...form, longDescription: value })}
        variant="edit"
      />
      <SpotifyTrackField
        variant="edit"
        value={spotifyTrackUrl}
        error={spotifyError}
        onChange={(next) => {
          setSpotifyTrackUrl(next)
          if (parseSpotifyTrackUrl(next).ok) setSpotifyError(null)
        }}
      />
      <AgeChoice value={age} onChange={setAge} />
      <Field label="Admission cap" value={form.admissionCap} onChange={(v) => setForm({ ...form, admissionCap: v })} type="number" />
      <label className="flex items-center justify-between gap-4 border border-zinc-800 px-3 py-3" htmlFor="show-guestlist">
        <span className="text-sm text-white">Show guestlist on event page</span>
        <input
          id="show-guestlist"
          type="checkbox"
          checked={showGuestlist}
          onChange={(e) => setShowGuestlist(e.target.checked)}
          className="h-4 w-4"
        />
      </label>
      <div className="space-y-2 border border-zinc-800 p-3">
        <p className="text-xs uppercase tracking-wider text-zinc-400">Scanning window ({zone})</p>
        <label className="block text-xs text-zinc-400">
          Opens
          <input type="datetime-local" value={opensLocal} onChange={(e) => setOpensLocal(e.target.value)} className="mt-1 w-full bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm text-white" />
        </label>
        <label className="block text-xs text-zinc-400">
          Closes
          <input type="datetime-local" value={cutoffLocal} onChange={(e) => setCutoffLocal(e.target.value)} className="mt-1 w-full bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm text-white" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const closes = new Date(new Date(event.startsAt).getTime() + 2 * 60 * 60 * 1000)
              setCutoffLocal(utcToZonedInput(closes, zone))
            }}
            className="border border-zinc-600 px-3 py-2 text-xs text-white"
          >
            Closes 2 hours after start
          </button>
          <button
            type="button"
            onClick={() => setCutoffLocal(utcToZonedInput(new Date(), zone))}
            className="border border-zinc-600 px-3 py-2 text-xs text-white"
          >
            Stop scanning now
          </button>
        </div>
      </div>
      {event.venue && (
        <p className="text-xs text-zinc-500">{event.venue.name} · {event.venue.city}, {event.venue.state}</p>
      )}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className="bg-[#CC0000] text-white px-5 py-2 text-sm uppercase tracking-wider disabled:opacity-40">
          {pending ? 'Saving…' : 'Save'}
        </button>
        {msg && <span className={`text-sm ${msg === 'Saved' ? 'text-green-400' : 'text-red-400'}`}>{msg}</span>}
      </div>
    </form>
  )
}

const GROUP_NAME_MAX = 60

function PencilIcon() {
  return (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
    </svg>
  )
}

function GroupNameEditor({
  group,
  eventId,
  onSaved,
}: {
  group: TicketGroupRow
  eventId: string
  onSaved: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(group.name)
  const [seenName, setSeenName] = useState(group.name)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const errorId = `group-name-error-${group.id}`

  if (!editing && group.name !== seenName) {
    setSeenName(group.name)
    setDraft(group.name)
  }

  function begin() {
    setDraft(group.name)
    setMessage(null)
    setEditing(true)
  }

  function cancel() {
    if (saving) return
    setDraft(group.name)
    setMessage(null)
    setEditing(false)
  }

  async function save() {
    const name = draft.trim()
    if (!name) {
      setMessage('Name is required')
      return
    }
    if (name.length > GROUP_NAME_MAX) {
      setMessage('Name must be 60 characters or fewer')
      return
    }
    if (name === group.name) {
      setMessage(null)
      setEditing(false)
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      const res = await fetch(`/api/admin/ticket-groups/${group.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, eventId }),
      })
      const body = await res.json().catch(() => ({})) as { error?: string }
      if (!res.ok) {
        setMessage(body.error ?? 'Could not rename the group')
        return
      }
      await onSaved()
      setEditing(false)
    } catch {
      setMessage('Could not rename the group')
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            cancel()
          }
        }}
        className="space-y-2"
      >
        <label className="block">
          <span className="sr-only">Group name</span>
          {/* 16px text keeps iOS from zooming the field on focus. */}
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            maxLength={GROUP_NAME_MAX}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="done"
            aria-invalid={message ? true : undefined}
            aria-describedby={message ? errorId : undefined}
            className="min-h-11 w-full border border-zinc-600 bg-black px-3 text-base text-white focus:border-[#CC0000] focus:outline-none"
          />
        </label>
        {message ? <p id={errorId} className="text-sm text-red-400">{message}</p> : null}
        <div className="flex gap-2">
          <button type="submit" disabled={saving} className="min-h-11 flex-1 bg-[#CC0000] text-sm font-medium text-white disabled:opacity-40">
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button type="button" onClick={cancel} disabled={saving} className="min-h-11 border border-zinc-600 px-4 text-sm text-white disabled:opacity-40">
            Cancel
          </button>
        </div>
      </form>
    )
  }

  return (
    <button
      type="button"
      onClick={begin}
      aria-label={group.isHidden ? `Rename ${group.name}, currently hidden` : `Rename ${group.name}`}
      className="flex min-h-11 w-full items-center gap-2 text-left"
    >
      <span className="min-w-0 flex-1 truncate text-sm text-white">
        {group.name}
        {group.isHidden ? <span className="text-zinc-500"> · hidden</span> : null}
      </span>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-zinc-700 text-zinc-200">
        <PencilIcon />
      </span>
    </button>
  )
}

function TierLimitsEditor({ tier, onSaved }: { tier: Tier; onSaved: () => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [desc, setDesc] = useState(tier.description ?? '')
  const [perOrder, setPerOrder] = useState(String(tier.maxPerOrder ?? 8))
  const [perPerson, setPerPerson] = useState(tier.maxPerPerson ? String(tier.maxPerPerson) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const summary = [
    `Per order: ${tier.maxPerOrder ?? 8}`,
    tier.maxPerPerson ? `Per person: ${tier.maxPerPerson}` : 'Per person: no limit',
  ].join(' · ')

  if (!editing) {
    return (
      <div className="mt-2 text-[11px] text-zinc-500">
        {tier.description ? <p className="mb-0.5 text-zinc-400">{tier.description}</p> : null}
        <button
          type="button"
          onClick={() => {
            setDesc(tier.description ?? ''); setPerOrder(String(tier.maxPerOrder ?? 8)); setPerPerson(tier.maxPerPerson ? String(tier.maxPerPerson) : ''); setError(null); setEditing(true)
          }}
          className="underline decoration-dotted underline-offset-2 hover:text-white"
        >
          {summary} · Edit description &amp; limits
        </button>
      </div>
    )
  }

  async function save() {
    const order = parseInt(perOrder, 10)
    if (isNaN(order) || order < 1) { setError('Per order must be 1 or more'); return }
    const person = perPerson.trim() === '' ? null : parseInt(perPerson, 10)
    if (person !== null && (isNaN(person) || person < 1)) { setError('Per person must be 1 or more, or blank'); return }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/ticket-types/${tier.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ description: desc, maxPerOrder: order, maxPerPerson: person }),
      })
      const body = await res.json().catch(() => ({})) as { error?: string }
      if (!res.ok) { setError(body.error ?? 'Could not save'); return }
      await onSaved()
      setEditing(false)
    } catch {
      setError('Could not save')
    } finally {
      setSaving(false)
    }
  }

  const inputClass = 'w-full bg-zinc-800 border border-zinc-600 text-white text-sm px-2 py-1.5'
  return (
    <div className="mt-2 space-y-2 border border-zinc-700 p-2">
      <label className="block text-[11px] text-zinc-400">Description
        <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[11px] text-zinc-400">Max per order
          <input type="number" min="1" value={perOrder} onChange={(e) => setPerOrder(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-[11px] text-zinc-400">Limit per person (blank = none)
          <input type="number" min="1" value={perPerson} onChange={(e) => setPerPerson(e.target.value)} placeholder="1 for free tickets" className={inputClass} />
        </label>
      </div>
      {error && <p className="text-red-400 text-xs">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={() => void save()} disabled={saving} className="text-xs text-green-400 hover:text-green-300 disabled:opacity-40">{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={() => setEditing(false)} disabled={saving} className="text-xs text-zinc-500 hover:text-white disabled:opacity-40">Cancel</button>
      </div>
    </div>
  )
}

/** The date and time a hidden paid ticket shows by itself. Shown only for tickets that can use it. */
function TierReleaseEditor({ tier, timeZone, onSaved }: { tier: Tier; timeZone: string; onSaved: () => Promise<void> }) {
  const saved = tier.scheduledReleaseAt ? utcToZonedInput(new Date(tier.scheduledReleaseAt), timeZone) : ''
  const [editing, setEditing] = useState(false)
  const [when, setWhen] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!editing) {
    return (
      <div className="mt-1 text-[11px] text-zinc-500">
        <button type="button" onClick={() => { setWhen(saved); setError(null); setEditing(true) }} className="underline decoration-dotted underline-offset-2 hover:text-white">
          {tier.autoRelease && tier.scheduledReleaseAt ? `Shows automatically ${releaseLabel(tier.scheduledReleaseAt, timeZone)}` : 'Automatic release: off'} · Edit
        </button>
      </div>
    )
  }

  async function save(on: boolean) {
    const at = on ? zonedLocalToUtc(when, timeZone) : null
    if (on && !at) { setError('Choose the date and time it should show.'); return }
    if (at && at <= new Date()) { setError('That time has passed. Press Hidden to show the ticket now.'); return }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/ticket-types/${tier.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(at ? { autoRelease: true, scheduledReleaseAt: at.toISOString() } : { autoRelease: false }),
      })
      const body = await res.json().catch(() => ({})) as { error?: string }
      if (!res.ok) { setError(body.error ?? 'Could not save'); return }
      await onSaved()
      setEditing(false)
    } catch {
      setError('Could not save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-2 space-y-2 text-[11px] text-zinc-500">
      <label className="block">
        <span className="block mb-1">Show automatically at ({timeZone === 'America/Chicago' ? 'Central' : timeZone} time)</span>
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="bg-zinc-900 border border-zinc-700 text-white px-2 py-1 text-xs" />
      </label>
      <p>Guests can buy it from its sale start to its sale end. Pressing Hide or Show on the ticket cancels this.</p>
      {error && <p className="text-red-400">{error}</p>}
      <div className="flex gap-3">
        <button type="button" disabled={saving} onClick={() => void save(true)} className="text-white disabled:opacity-40">{saving ? 'Saving…' : 'Save'}</button>
        {tier.autoRelease && <button type="button" disabled={saving} onClick={() => void save(false)} className="text-red-300 disabled:opacity-40">Turn off</button>}
        <button type="button" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
      </div>
    </div>
  )
}

function releaseLabel(at: Date | string, timeZone: string): string {
  return new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short' })
}

/** What guests see now: a scheduled ticket reads as public once its release time has passed. */
function shownNow(tier: Tier): string {
  return shownVisibility(tier, tier.autoRelease === true, new Date())
}

function TierScanEditor({ tier, timeZone, onSaved }: { tier: Tier; timeZone: string; onSaved: () => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(() => scanDraftFrom(tier.scanRestriction, timeZone))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saved = tier.scanRestriction
  const summary = saved?.enabled && saved.cutoffAt
    ? `Entry ${saved.opensAt ? `from ${new Date(saved.opensAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })} ` : ''}until ${new Date(saved.cutoffAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })}${saved.overrideAllowed ? ' · admin override on' : ''}`
    : 'No entry time limit'

  if (!editing) {
    return (
      <div className="mt-1 text-[11px] text-zinc-500">
        <button type="button" onClick={() => { setDraft(scanDraftFrom(tier.scanRestriction, timeZone)); setError(null); setEditing(true) }} className="underline decoration-dotted underline-offset-2 hover:text-white">
          {summary} · Edit scan restrictions
        </button>
      </div>
    )
  }

  async function save() {
    const payload = scanDraftPayload(draft, timeZone)
    if (!payload.ok) { setError(payload.error); return }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/ticket-types/${tier.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scanRestriction: payload.value }),
      })
      const body = await res.json().catch(() => ({})) as { error?: string }
      if (!res.ok) { setError(body.error ?? 'Could not save'); return }
      await onSaved()
      setEditing(false)
    } catch {
      setError('Could not save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-2 space-y-2">
      <ScanRestrictionFields draft={draft} onChange={setDraft} timeZone={timeZone} />
      {error && <p className="text-red-400 text-xs">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={() => void save()} disabled={saving} className="text-xs text-green-400 hover:text-green-300 disabled:opacity-40">{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={() => setEditing(false)} disabled={saving} className="text-xs text-zinc-500 hover:text-white disabled:opacity-40">Cancel</button>
      </div>
    </div>
  )
}

function TierCapEditor({
  tier,
  onSaved,
}: {
  tier: Tier
  onSaved: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(tier.inventoryCap))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => { setDraft(String(tier.inventoryCap)); setError(null); setEditing(true) }}
        className="text-zinc-400 hover:text-white underline decoration-dotted underline-offset-2 text-sm text-right w-full"
        title="Click to edit capacity"
      >
        {tier.inventoryCap}
      </button>
    )
  }

  async function save() {
    const cap = parseInt(draft, 10)
    if (isNaN(cap) || cap < 1) { setError('Must be ≥ 1'); return }
    if (cap === tier.inventoryCap) { setEditing(false); return }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/ticket-types/${tier.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ inventoryCap: cap }),
      })
      if (!res.ok) { setError('Could not update cap'); return }
      await onSaved()
      setEditing(false)
    } catch {
      setError('Could not update cap')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <input
          type="number"
          min="1"
          step="1"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setEditing(false) }}
          disabled={saving}
          autoFocus
          className="w-16 bg-zinc-800 border border-zinc-600 text-white text-sm px-2 py-1 text-right"
        />
        <button type="button" onClick={() => void save()} disabled={saving} className="text-xs text-green-400 hover:text-green-300 disabled:opacity-40">Save</button>
        <button type="button" onClick={() => setEditing(false)} disabled={saving} className="text-xs text-zinc-500 hover:text-white disabled:opacity-40">✕</button>
      </div>
      {error && <p className="text-red-400 text-xs">{error}</p>}
    </div>
  )
}

function TierPriceEditor({
  tier,
  onSaved,
}: {
  tier: Tier
  onSaved: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const people = peoplePerPrice(tier)
  const [draft, setDraft] = useState(priceBoxValue(tier.priceCents, people))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => { setDraft(priceBoxValue(tier.priceCents, people)); setError(null); setEditing(true) }}
        className="text-zinc-300 hover:text-white underline decoration-dotted underline-offset-2 text-sm text-right w-full"
        title="Click to edit price"
      >
        {formatCents(tier.priceCents)}
      </button>
    )
  }

  async function save() {
    const cents = priceBoxCents(draft, people, tier.priceCents)
    if (isNaN(cents) || cents < 0) { setError('Invalid price'); return }
    if (cents === tier.priceCents) { setEditing(false); return }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/ticket-types/${tier.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ priceCents: cents }),
      })
      if (!res.ok) { setError('Could not update price'); return }
      await onSaved()
      setEditing(false)
    } catch {
      setError('Could not update price')
    } finally {
      setSaving(false)
    }
  }

  const packLine = packPriceLine(priceBoxCents(draft, people, tier.priceCents), people)
  return (
    <div className="flex flex-col items-end gap-1">
      {people > 1 && <span className="text-[11px] text-zinc-500">Price per person</span>}
      <div className="flex items-center gap-1">
        <span className="text-zinc-400 text-sm">$</span>
        <input
          type="number"
          min="0"
          step="0.01"
          value={draft}
          aria-label={people > 1 ? 'Price per person' : 'Price'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setEditing(false) }}
          disabled={saving}
          autoFocus
          className="w-20 bg-zinc-800 border border-zinc-600 text-white text-sm px-2 py-1 text-right"
        />
        <button type="button" onClick={() => void save()} disabled={saving} className="text-xs text-green-400 hover:text-green-300 disabled:opacity-40">Save</button>
        <button type="button" onClick={() => setEditing(false)} disabled={saving} className="text-xs text-zinc-500 hover:text-white disabled:opacity-40">✕</button>
      </div>
      {packLine && <p className="text-[11px] text-zinc-500">{packLine}</p>}
      {error && <p className="text-red-400 text-xs">{error}</p>}
    </div>
  )
}

function TicketsTab({
  eventId,
  tiers,
  groups,
  timeZone,
  onReload,
}: {
  eventId: string
  tiers: Tier[]
  groups: TicketGroupRow[]
  timeZone: string
  onReload: () => Promise<void>
}) {
  const [showNew, setShowNew] = useState(false)
  const [scanDraft, setScanDraft] = useState(emptyScanDraft())
  const [groupName, setGroupName] = useState('')
  const [form, setForm] = useState({ name: '', priceCents: '', inventoryCap: '', admits: '1', minPerOrder: '1', maxPerOrder: '8', maxPerPerson: '', visibility: 'public', description: '', kind: DEFAULT_TICKET_KIND, groupId: '', isTable: false, releaseAt: '' })
  const [pending, setPending] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const orderedGroups = useMemo(
    () => [...groups].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
    [groups],
  )
  const [rows, setRows] = useState(orderedGroups)
  const saveToken = useRef(0)
  useEffect(() => {
    setRows(orderedGroups)
  }, [orderedGroups])

  // 2 or more: the price box is per person, and the whole pack's price is what gets saved.
  const people = peoplePerPrice({ bundleSize: parseBundleSize(form.admits), isTable: form.isTable })
  const packLine = packPriceLine(priceBoxCents(form.priceCents, people), people)

  async function createTier(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    const inventoryCap = parseInventoryCap(form.inventoryCap)
    if (inventoryCap === null) {
      setError('Capacity must be a whole number of at least 1.')
      setPending(false)
      return
    }
    const scan = scanDraftPayload(scanDraft, timeZone)
    if (!scan.ok) { setError(scan.error); setPending(false); return }
    const releaseAt = form.visibility === 'hidden' && form.releaseAt ? zonedLocalToUtc(form.releaseAt, timeZone) : null
    const res = await fetch('/api/admin/ticket-types', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        eventId,
        name: form.name,
        priceCents: priceBoxCents(form.priceCents, people),
        inventoryCap,
        admits: Number(form.admits),
        bundleSize: Number(form.admits),
        minPerOrder: Number(form.minPerOrder),
        maxPerOrder: Number(form.maxPerOrder),
        maxPerPerson: form.maxPerPerson.trim() === '' ? null : Number(form.maxPerPerson),
        scanRestriction: scan.value,
        kind: form.kind,
        visibility: form.visibility,
        ...(releaseAt ? { autoRelease: true, scheduledReleaseAt: releaseAt.toISOString() } : {}),
        description: optionalText(form.description),
        groupId: form.groupId || null,
        isTable: form.isTable,
      }),
    })
    const body = await res.json().catch(() => ({})) as Tier & { error?: string }
    if (!res.ok) { setError(body.error ?? 'Failed'); setPending(false); return }
    setShowNew(false)
    setScanDraft(emptyScanDraft())
    setForm({ name: '', priceCents: '', inventoryCap: '', admits: '1', minPerOrder: '1', maxPerOrder: '8', maxPerPerson: '', visibility: 'public', description: '', kind: DEFAULT_TICKET_KIND, groupId: form.groupId, isTable: false, releaseAt: '' })
    setPending(false)
    await onReload()
  }

  async function addGroup() {
    const name = groupName.trim()
    if (!name) return
    setPending(true)
    setError(null)
    const res = await fetch('/api/admin/ticket-groups', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventId, name, sortOrder: groups.length }),
    })
    const body = await res.json().catch(() => ({})) as { error?: string }
    if (!res.ok) { setError(body.error ?? 'Could not add the group'); setPending(false); return }
    setGroupName('')
    setPending(false)
    await onReload()
  }

  async function patchGroup(id: string, data: Record<string, unknown>) {
    const res = await fetch(`/api/admin/ticket-groups/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { error?: string }
      setError(body.error ?? 'Could not update the group')
      return
    }
    await onReload()
  }

  async function saveOrder(next: TicketGroupRow[]) {
    const token = ++saveToken.current
    setOrdering(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/ticket-groups/reorder', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ eventId, ids: next.map((group) => group.id) }),
      })
      if (token !== saveToken.current) return
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string }
        setError(body.error ?? 'Could not save the group order')
      }
      await onReload()
    } catch {
      if (token !== saveToken.current) return
      setError('Could not save the group order')
      await onReload()
    } finally {
      if (token === saveToken.current) setOrdering(false)
    }
  }

  async function deleteGroup(group: TicketGroupRow) {
    const inside = tiers.filter((tier) => tier.groupId === group.id)
    const moveTickets = inside.length > 0 && window.confirm(`Move ${inside.length} ticket${inside.length === 1 ? '' : 's'} out of “${group.name}” and delete the group?`)
    if (inside.length > 0 && !moveTickets) return
    const res = await fetch(`/api/admin/ticket-groups/${group.id}`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ moveTickets }),
    })
    const body = await res.json().catch(() => ({})) as { error?: string }
    if (!res.ok) { setError(body.error ?? 'Could not delete the group'); return }
    await onReload()
  }

  async function setTable(tier: Tier) {
    await fetch(`/api/admin/ticket-types/${tier.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ isTable: !tier.isTable }),
    })
    await onReload()
  }

  async function moveTier(tier: Tier, groupId: string) {
    await fetch(`/api/admin/ticket-types/${tier.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ groupId: groupId || null }),
    })
    await onReload()
  }

  async function toggleVisibility(tier: Tier) {
    const next = shownNow(tier) === 'hidden' ? 'public' : 'hidden'
    await fetch(`/api/admin/ticket-types/${tier.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ visibility: next }),
    })
    await onReload()
  }

  async function forceSoldOut(tier: Tier) {
    if (tier.soldCount >= tier.inventoryCap) return
    if (!window.confirm(`Mark "${tier.name}" as sold out? This sets the cap to ${tier.soldCount} (current sold). You can raise it again from the Cap column.`)) return
    await fetch(`/api/admin/ticket-types/${tier.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ inventoryCap: tier.soldCount || 1 }),
    })
    await onReload()
  }

  async function moveTierOrder(tier: Tier, direction: -1 | 1) {
    const siblings = tiers
      .filter((item) => item.groupId === tier.groupId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
    const index = siblings.findIndex((item) => item.id === tier.id)
    const swap = siblings[index + direction]
    if (!swap) return
    await fetch(`/api/admin/ticket-types/${tier.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sortOrder: swap.sortOrder }),
    })
    await fetch(`/api/admin/ticket-types/${swap.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sortOrder: tier.sortOrder }),
    })
    await onReload()
  }

  return (
    <div className="pb-16">
      <section className="mb-6 space-y-3">
        <h2 className="text-sm font-semibold text-white">Ticket groups</h2>
        <p className="text-xs text-zinc-500">This order is how groups show on the event page. Inside a group, the cheapest ticket is listed first.</p>
        <div className="flex gap-2">
          <input
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Group name"
            aria-label="New group name"
            className="min-h-11 flex-1 bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-base focus:outline-none focus:border-[#CC0000]"
          />
          <button type="button" onClick={() => void addGroup()} disabled={pending || !groupName.trim()} className="min-h-11 bg-white text-black px-3 py-2 text-xs uppercase tracking-wider disabled:opacity-40">
            Add group
          </button>
        </div>
        <ReorderableGroupList
          groups={rows}
          label={(group) => group.name}
          disabled={ordering}
          onReorder={(next, persist) => {
            setRows(next)
            if (persist) void saveOrder(next)
          }}
          renderGroup={(group) => (
            <>
              <GroupNameEditor group={group} eventId={eventId} onSaved={onReload} />
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" aria-label={group.isHidden ? `Show ${group.name}` : `Hide ${group.name}`} onClick={() => void patchGroup(group.id, { isHidden: !group.isHidden })} className="min-h-11 border border-zinc-700 px-3 text-sm text-zinc-300">
                  {group.isHidden ? 'Show' : 'Hide'}
                </button>
                <button type="button" aria-label={`Delete ${group.name}`} onClick={() => void deleteGroup(group)} className="min-h-11 border border-zinc-700 px-3 text-sm text-red-300">Delete</button>
              </div>
              <button type="button" aria-label={`Add a ticket to ${group.name}`} onClick={() => { setForm((current) => ({ ...current, groupId: group.id })); setShowNew(true) }} className="mt-1 inline-flex min-h-11 items-center text-sm uppercase tracking-wider text-[#CC0000]">
                Add ticket
              </button>
            </>
          )}
        />
      </section>
      <div className="mb-4 flex justify-end">
        <button onClick={() => setShowNew(!showNew)} className="fixed bottom-20 right-4 z-40 md:static bg-[#CC0000] text-white px-4 py-2 text-xs uppercase tracking-wider">
          + Add tier
        </button>
      </div>

      {showNew && (
        <form onSubmit={createTier} className="bg-zinc-900 border border-zinc-800 p-4 mb-4 space-y-3">
          <p className="text-sm text-white font-medium mb-2">New ticket tier</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
            <div>
              <Field label={people > 1 ? 'Price per person' : 'Price ($)'} value={form.priceCents} onChange={(v) => setForm({ ...form, priceCents: v })} type="number" required />
              {packLine && <p className="mt-1 text-[11px] text-zinc-500">{packLine}</p>}
            </div>
          </div>
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Kind *</span>
            <select
              aria-label="Ticket kind"
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind })}
              className="w-full bg-zinc-800 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
            >
              {TICKET_KINDS.map((kind) => (
                <option key={kind} value={kind}>{TICKET_KIND_LABELS[kind]}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Capacity" value={form.inventoryCap} onChange={(v) => setForm({ ...form, inventoryCap: v })} type="number" required min={1} step={1} inputMode="numeric" />
            <div>
              <Field label="Tickets per bundle" value={form.admits} onChange={(v) => setForm({ ...form, admits: v })} type="number" required />
              <p className="mt-1 text-[11px] text-zinc-500">
                {Number(form.admits) > 1
                  ? people > 1 ? `Name it like “Group of ${form.admits}”.` : `Name it like “Group of ${form.admits}”. ${form.priceCents ? `About $${(Number(form.priceCents) / Number(form.admits)).toFixed(2)} per ticket.` : 'The price is for the whole bundle.'}`
                  : '1 is a single ticket. Up to 20.'}
              </p>
            </div>
            <div>
              <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Visibility</span>
              <select
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                className="w-full bg-zinc-800 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
              >
                <option value="public">Public</option>
                <option value="hidden">Hidden</option>
                <option value="access_code">Access code</option>
              </select>
            </div>
          </div>
          {form.visibility === 'hidden' && (
            <Field label="Show automatically at (optional, paid tickets)" value={form.releaseAt} onChange={(v) => setForm({ ...form, releaseAt: v })} type="datetime-local" />
          )}
          <label className="block">
            <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Group</span>
            <select
              aria-label="Ticket group"
              value={form.groupId}
              onChange={(e) => setForm({ ...form, groupId: e.target.value })}
              className="w-full bg-zinc-800 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
            >
              <option value="">Ungrouped</option>
              {rows.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={form.isTable}
              onChange={(event) => setForm({ ...form, isTable: event.target.checked })}
              className="mt-1"
            />
            <span>
              Table
              <span className="mt-1 block text-[11px] text-zinc-500">
                One QR code for the whole table. The fee counts {TABLE_GUESTS} guests. This is not a guest count.
              </span>
            </span>
          </label>
          <Field label="Description (optional)" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
          <Field label="Limit per person (optional): 1 = one ticket per email/account, ever" value={form.maxPerPerson} onChange={(v) => setForm({ ...form, maxPerPerson: v })} type="number" />
          <ScanRestrictionFields draft={scanDraft} onChange={setScanDraft} timeZone={timeZone} />
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="bg-[#CC0000] text-white px-4 py-2 text-xs uppercase tracking-wider disabled:opacity-40">
              {pending ? 'Creating…' : 'Create'}
            </button>
            <button type="button" onClick={() => setShowNew(false)} className="text-zinc-400 text-sm px-3">Cancel</button>
          </div>
        </form>
      )}

      {tiers.length === 0 ? (
        <p className="text-zinc-500 text-sm">No ticket tiers yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
              <th className="pb-2 pr-6 text-left">Tier</th>
              <th className="pb-2 pr-6 text-left">Visibility</th>
              <th className="pb-2 pr-6 text-right">Price</th>
              <th className="pb-2 pr-6 text-right">Sold</th>
              <th className="pb-2 text-right">Cap</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {tiers.sort((a, b) => a.sortOrder - b.sortOrder).map((tier) => (
              <tr key={tier.id}>
                <td className="py-2.5 pr-6 text-white">
                  <div>{tier.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <button
                      type="button"
                      aria-pressed={tier.isTable}
                      aria-label={tier.isTable ? `${tier.name} is a table` : `Mark ${tier.name} as a table`}
                      onClick={() => void setTable(tier)}
                      className="text-[10px] text-zinc-400 border border-zinc-700 px-1.5 py-0.5"
                    >
                      {tier.isTable ? 'Table' : 'Mark as table'}
                    </button>
                    <button type="button" aria-label={`Move ${tier.name} up`} onClick={() => void moveTierOrder(tier, -1)} className="text-[10px] text-zinc-400 border border-zinc-700 px-1.5 py-0.5">↑</button>
                    <button type="button" aria-label={`Move ${tier.name} down`} onClick={() => void moveTierOrder(tier, 1)} className="text-[10px] text-zinc-400 border border-zinc-700 px-1.5 py-0.5">↓</button>
                    <button
                      type="button"
                      aria-label={shownNow(tier) === 'hidden' ? `Show ${tier.name}` : `Hide ${tier.name}`}
                      onClick={() => void toggleVisibility(tier)}
                      className={`text-[10px] border px-1.5 py-0.5 ${shownNow(tier) === 'hidden' ? 'border-amber-700 text-amber-400' : 'border-zinc-700 text-zinc-400'}`}
                    >
                      {shownNow(tier) === 'hidden' ? 'Hidden' : 'Hide'}
                    </button>
                    {tier.soldCount < tier.inventoryCap && (
                      <button
                        type="button"
                        aria-label={`Mark ${tier.name} as sold out`}
                        onClick={() => void forceSoldOut(tier)}
                        className="text-[10px] border border-zinc-700 text-zinc-400 px-1.5 py-0.5"
                      >
                        Sold out
                      </button>
                    )}
                    <select
                      aria-label={`Group for ${tier.name}`}
                      value={tier.groupId ?? ''}
                      onChange={(e) => void moveTier(tier, e.target.value)}
                      className="bg-zinc-900 border border-zinc-700 text-zinc-300 text-[10px] px-1 py-0.5"
                    >
                      <option value="">Ungrouped</option>
                      {rows.map((group) => (
                        <option key={group.id} value={group.id}>{group.name}</option>
                      ))}
                    </select>
                  </div>
                  <TierLimitsEditor tier={tier} onSaved={onReload} />
                  <TierScanEditor tier={tier} timeZone={timeZone} onSaved={onReload} />
                  {!autoReleaseProblem({ ...tier, scheduledReleaseAt: tier.scheduledReleaseAt ?? new Date() }) && <TierReleaseEditor tier={tier} timeZone={timeZone} onSaved={onReload} />}
                </td>
                <td className="py-2.5 pr-6 text-zinc-400 text-xs">
                  {shownNow(tier) === 'hidden' ? <span className="text-amber-400">hidden</span> : shownNow(tier)}
                </td>
                <td className="py-2.5 pr-6 text-right"><TierPriceEditor tier={tier} onSaved={onReload} /></td>
                <td className="py-2.5 pr-6 text-right text-zinc-300">{tier.soldCount}</td>
                <td className="py-2.5 text-right"><TierCapEditor tier={tier} onSaved={onReload} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function OrdersTab({ orders }: { orders: Order[] }) {
  if (orders.length === 0) return <p className="text-zinc-500 text-sm">No orders yet.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
            <th className="pb-2 pr-6 text-left">Order #</th>
            <th className="pb-2 pr-6 text-left">Name</th>
            <th className="pb-2 pr-6 text-left">Tickets</th>
            <th className="pb-2 pr-6 text-left">Email</th>
            <th className="pb-2 pr-6 text-left">Phone</th>
            <th className="pb-2 pr-6 text-left">Gender</th>
            <th className="pb-2 pr-6 text-left">Status</th>
            <th className="pb-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {orders.map((order) => (
            <tr key={order.id}>
              <td className="py-2.5 pr-6 font-mono text-zinc-300 text-xs">{order.publicNumber}</td>
              <td className="py-2.5 pr-6 text-white">{order.name}</td>
              <td className="py-2.5 pr-6 text-xs">
                {order.items && order.items.length > 0 ? (
                  <>
                    {order.items.map((item, index) => (
                      <div key={index} className="text-white">{item.quantity} × {item.ticketType.name}</div>
                    ))}
                    <div className="mt-0.5 text-zinc-500">
                      {order.items.reduce((sum, item) => sum + item.quantity * Math.max(item.admits, 1), 0)} ticket{order.items.reduce((sum, item) => sum + item.quantity * Math.max(item.admits, 1), 0) === 1 ? '' : 's'}
                    </div>
                  </>
                ) : '—'}
              </td>
              <td className="py-2.5 pr-6 text-zinc-400 text-xs">{order.email}</td>
              <td className="py-2.5 pr-6 text-zinc-300 text-xs">{order.buyerPhone || order.phone || '—'}</td>
              <td className="py-2.5 pr-6 text-zinc-300 text-xs">{order.buyerGender ? GENDER_LABELS[order.buyerGender] : '—'}</td>
              <td className="py-2.5 pr-6">
                <span className={`text-xs px-1.5 py-0.5 rounded ${
                  order.status === 'paid' ? 'bg-green-900/40 text-green-400' : 'bg-zinc-800 text-zinc-400'
                }`}>{order.status}</span>
              </td>
              <td className="py-2.5 text-right text-zinc-300">{formatCents(order.totalCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AnalyticsTab({ analytics }: { analytics: Analytics | null }) {
  if (!analytics) return <p className="text-zinc-500 text-sm">Loading analytics…</p>
  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        {[
          { label: 'Tickets sold', value: String(analytics.ticketsSold) },
          { label: 'Net revenue', value: formatCents(analytics.ticketRevenueCents) },
          { label: 'Ticketing fees', value: formatCents(analytics.ticketingFeesCents) },
          { label: 'Check-ins', value: `${analytics.checkIns} / ${analytics.totalAdmissions}` },
          { label: 'Page visits', value: (analytics.pageVisits ?? 0).toLocaleString() },
        ].map((stat) => (
          <div key={stat.label} className="bg-zinc-900 border border-zinc-800 p-4">
            <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">{stat.label}</p>
            <p className="text-xl font-bold text-white">{stat.value}</p>
          </div>
        ))}
      </div>
      <p className="-mt-4 mb-8 text-sm text-zinc-400">
        Gross collected <span className="text-white">{formatCents(analytics.grossCollectedCents)}</span>
        {analytics.taxCents !== 0 && <> · Tax <span className="text-white">{formatCents(analytics.taxCents)}</span></>}
        {analytics.refundedCents > 0 && <> · Refunded <span className="text-white">{formatCents(analytics.refundedCents)}</span></>}
        <span className="mt-1 block text-xs text-zinc-500">Net revenue is ticket prices after discounts and refunds, without ticketing fees or tax. Gross collected is everything buyers paid, less refunds.</span>
      </p>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
            <th className="pb-2 pr-6 text-left">Tier</th>
            <th className="pb-2 pr-6 text-right">Sold</th>
            <th className="pb-2 pr-6 text-right">Remaining</th>
            <th className="pb-2 pr-6 text-right">Issued</th>
            <th className="pb-2 pr-6 text-right">Check-ins</th>
            <th className="pb-2 pr-6 text-right">Unredeemed</th>
            <th className="pb-2 pr-6 text-right">Expired unused</th>
            <th className="pb-2 pr-6 text-right">Expired scans</th>
            <th className="pb-2 text-right">Overrides</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {analytics.byTier.map((tier) => (
            <tr key={tier.id}>
              <td className="py-2.5 pr-6 text-white">{tier.name}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-300">{tier.sold}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-400">{tier.remaining}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-400">{tier.issued ?? '—'}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-400">{tier.checkedIn}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-400">{tier.unredeemed ?? '—'}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-400">{tier.restricted ? tier.expiredUnused ?? 0 : '—'}</td>
              <td className="py-2.5 pr-6 text-right text-zinc-400">{tier.restricted ? (tier.expiredAttempts ?? 0) + (tier.notOpenAttempts ?? 0) : '—'}</td>
              <td className="py-2.5 text-right text-zinc-400">{tier.restricted ? tier.overrides ?? 0 : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-10">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">Tracking links</h3>
        {analytics.visitsByLink?.length ? (
          <ul className="divide-y divide-zinc-800 border border-zinc-800 bg-zinc-900">
            {analytics.visitsByLink.map((link) => (
              <li key={link.ref} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                <span className="min-w-0 truncate text-white">{link.ref}</span>
                <span className="shrink-0 text-zinc-300">{link.views.toLocaleString()} {link.views === 1 ? 'visit' : 'visits'}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">No visits from tagged links yet. Add ?ref=name to the end of the event link, like ?ref=instagram, and its visits show here.</p>
        )}
      </div>
      {analytics.sales && (
        <div className="mt-10">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">Door vs online</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {([['Online', analytics.sales.online], ['Door', analytics.sales.door]] as const).map(([label, row]) => (
              <div key={label} className="bg-zinc-900 border border-zinc-800 p-4">
                <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">{label}</p>
                <p className="text-xl font-bold text-white">{formatCents(row.revenueCents)}</p>
                <p className="mt-1 text-sm text-zinc-400">{row.orders} orders · {row.tickets} tickets</p>
              </div>
            ))}
          </div>
          {analytics.sales.staff.length > 0 && (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase tracking-wider">
                    <th className="pb-2 pr-6 text-left">Staff</th>
                    <th className="pb-2 pr-6 text-right">Check-ins</th>
                    <th className="pb-2 pr-6 text-right">Door sales</th>
                    <th className="pb-2 text-right">Door revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {analytics.sales.staff.map((row) => (
                    <tr key={row.email}>
                      <td className="py-2.5 pr-6 text-white">{row.email}</td>
                      <td className="py-2.5 pr-6 text-right text-zinc-300">{row.checkIns}</td>
                      <td className="py-2.5 pr-6 text-right text-zinc-300">{row.doorTickets}</td>
                      <td className="py-2.5 text-right text-zinc-400">{formatCents(row.doorRevenueCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function CheckInTab() {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<{ ok: boolean; name?: string; tier?: string; reason?: string } | null>(null)
  const [pending, setPending] = useState(false)

  async function scan(e: FormEvent) {
    e.preventDefault()
    if (!input.trim()) return
    setPending(true)
    setResult(null)
    const res = await fetch('/api/admin/checkin', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: input.trim() }),
    })
    const body = await res.json().catch(() => ({})) as { ok?: boolean; ticket?: { ownerName?: string; ticketType?: { name?: string } }; reason?: string }
    if (res.ok && body.ok) {
      setResult({ ok: true, name: body.ticket?.ownerName ?? '—', tier: body.ticket?.ticketType?.name ?? '—' })
    } else {
      setResult({ ok: false, reason: body.reason ?? 'Invalid ticket' })
    }
    setInput('')
    setPending(false)
  }

  return (
    <div className="max-w-sm">
      <p className="text-zinc-400 text-sm mb-4">Paste or scan a ticket token to check in.</p>
      <form onSubmit={scan} className="flex gap-2 mb-4">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ticket token…"
          className="flex-1 bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
          autoFocus
        />
        <button type="submit" disabled={pending || !input.trim()} className="bg-[#CC0000] text-white px-4 py-2 text-sm uppercase tracking-wider disabled:opacity-40">
          {pending ? '…' : 'Check in'}
        </button>
      </form>
      {result && (
        <div className={`p-4 border ${result.ok ? 'border-green-700 bg-green-900/20' : 'border-red-700 bg-red-900/20'}`}>
          {result.ok ? (
            <>
              <p className="text-green-400 font-bold text-lg mb-1">✓ Admitted</p>
              <p className="text-white text-sm">{result.name}</p>
              <p className="text-zinc-400 text-xs">{result.tier}</p>
            </>
          ) : (
            <p className="text-red-400">{result.reason}</p>
          )}
        </div>
      )}
    </div>
  )
}

function Field({
  label, value, onChange, type = 'text', required, min, step, inputMode,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  required?: boolean
  min?: number
  step?: number
  inputMode?: 'numeric' | 'decimal'
}) {
  return (
    <label className="block">
      <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">{label}{required && ' *'}</span>
      <input
        type={type}
        required={required}
        min={min}
        step={step}
        inputMode={inputMode ?? (type === 'number' ? 'decimal' : undefined)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
      />
    </label>
  )
}
