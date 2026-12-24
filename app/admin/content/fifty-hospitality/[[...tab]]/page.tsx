import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card, type LibPhoto } from '@/components/admin/fhg/fields'
import { InquiryRow } from '@/components/admin/fhg/InquiryRow'
import { AddPhotos, AddVideo, AlbumsPanel, MediaPanel } from '@/components/admin/fhg/MediaPanels'
import { BrandsPanel, EventsPanel, HomepagePanel, SeoPanel, SocialPanel, SourcesPanel, StatsPanel, WebsitePanel } from '@/components/admin/fhg/SettingsPanels'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { syncNowAction } from '@/lib/fhg/admin-actions'
import { ownerName } from '@/lib/fhg/brands'
import { loadSiteEvents } from '@/lib/fhg/events'
import { loadSettingsFresh, sanitizeSettings, type FhgSettings } from '@/lib/fhg/settings'
import { fhgReady, INQUIRY_STATUS_LABEL, INQUIRY_STATUSES, listInquiries, loadLibraryFresh, statTotals, type Metric } from '@/lib/fhg/store'
import { listSubscribers } from '@/lib/fhg/subscribers'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
export const metadata: Metadata = { title: 'Fifty Hospitality admin', robots: { index: false } }

const TABS = [['', 'Website'], ['media', 'Photos and videos'], ['inbox', 'Inbox']] as const

const when = (d: Date) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)

export default async function FhgAdmin({ params }: { params: Promise<{ tab?: string[] }> }) {
  await requireAdminPage()
  const tab = (await params).tab?.[0] ?? ''
  if (!TABS.some(([k]) => k === tab)) notFound()
  const [ready, settings] = await Promise.all([fhgReady(), loadSettingsFresh().catch(() => sanitizeSettings(null))])
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><Link href="/admin/content" className="text-sm text-zinc-400 underline underline-offset-4">Website content</Link><h1 className="mt-1 text-2xl font-bold">Fifty Hospitality website</h1></div><Link href="/fiftyhospitality" className="text-sm underline underline-offset-4">Open the website</Link></div>
      {!ready ? <p className="mt-4 rounded-lg border border-amber-700 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">Run the Fifty Hospitality SQL in Neon to turn on the media controls, inquiries, subscribers and analytics. The website already works without it.</p> : null}
      <nav aria-label="Fifty Hospitality admin" className="my-6 flex flex-wrap gap-2">{TABS.map(([k, l]) => <Link key={k} href={`/admin/content/fifty-hospitality${k ? `/${k}` : ''}`} aria-current={tab === k ? 'page' : undefined} className={`inline-flex min-h-9 items-center rounded-full px-3 text-sm ${tab === k ? 'bg-white text-black' : 'bg-zinc-900 text-zinc-300 hover:text-white'}`}>{l}</Link>)}</nav>
      {await panel(tab, settings)}
    </div>
  )
}

async function panel(tab: string, s: FhgSettings) {
  if (tab === 'inbox') return <><Inquiries kind="partnership" /><Inquiries kind="contact" /><Subscribers /><Analytics /></>
  // Hidden events stay in this list so they can be shown again.
  const [lib, events] = await Promise.all([loadLibraryFresh(), loadSiteEvents({ ...s, events: { hidden: [], featured: s.events.featured }, brands: {} })])
  if (tab === 'media') {
    return (
      <>
        <MediaPanel kind="photo" items={lib.items} albums={lib.albums} /><AddPhotos albums={lib.albums} />
        <AlbumsPanel albums={lib.albums} items={lib.items} events={events.map((e) => ({ id: e.id, name: e.name }))} />
        <MediaPanel kind="video" items={lib.items} albums={lib.albums} /><AddVideo /><SourcesPanel s={s} sync={syncNowAction} />
      </>
    )
  }
  const photos: LibPhoto[] = lib.items.filter((i) => i.kind === 'photo').map((i) => ({ src: i.src!, alt: i.alt }))
  return (
    <>
      <HomepagePanel s={s} library={photos} /><StatsPanel s={s} />
      <EventsPanel s={s} events={events.map((e) => ({ id: e.id, name: e.name, when: `${e.day}, ${e.time}`, where: `${e.venue}, ${e.city}`, host: e.hostedBy }))} />
      <BrandsPanel s={s} library={photos} /><SocialPanel s={s} /><SeoPanel s={s} library={photos} /><WebsitePanel s={s} />
    </>
  )
}

async function Inquiries({ kind }: { kind: 'partnership' | 'contact' }) {
  const list = await listInquiries(kind)
  if (kind === 'contact' && !list.length) return null // the site no longer has a contact form
  const statuses = INQUIRY_STATUSES.map((x) => [x, INQUIRY_STATUS_LABEL[x]] as const)
  return (
    <Card title={kind === 'partnership' ? 'Partnership inquiries' : 'Contact inquiries'} note="Business contacts only. They are never added to a marketing list.">
      {list.length === 0 ? <p className="text-sm text-zinc-400">None yet.</p> : <ul>{list.map(({ created_at, ...q }) => <InquiryRow key={q.id} q={{ ...q, when: when(created_at) }} statuses={statuses} />)}</ul>}
    </Card>
  )
}

async function Subscribers() {
  const list = await listSubscribers()
  const state: Record<string, string> = { done: 'Sent to Brevo or Laylo', pending: 'Will retry', failed: 'Did not go through' }
  return (
    <Card title="Newsletter subscribers" note="Each person is only added for the brands and channels they picked.">
      {list.length === 0 ? <p className="text-sm text-zinc-400">None yet.</p> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[46rem] text-left text-sm"><thead className="text-zinc-400"><tr>{['Name', 'Email', 'City', 'Brands', 'Said yes to', 'Status', 'Joined'].map((h) => <th key={h} className="py-2 pr-4 font-normal">{h}</th>)}</tr></thead>
          <tbody>{list.map((x) => <tr key={x.email} className="border-t border-zinc-800 align-top"><td className="py-2 pr-4">{x.first_name}</td><td className="pr-4">{x.email}</td><td className="pr-4">{x.city}</td><td className="pr-4">{x.brands.map(ownerName).join(', ')}</td><td className="pr-4">{[x.email_consent ? 'Email' : null, x.sms_consent ? 'Texts' : null].filter(Boolean).join(' and ')}</td><td className="pr-4">{state[x.sync_status]}{x.sync_note ? <span className="block text-xs text-zinc-400">{x.sync_note}</span> : null}</td><td>{when(x.created_at)}</td></tr>)}</tbody></table></div>
      )}
    </Card>
  )
}

const METRIC_LABEL: Record<Metric, string> = {
  page_view: 'Page views', brand_view: 'Brand page views', event_view: 'Event list views', ticket_click: 'Get Tickets clicks', gallery_view: 'Gallery views', album_view: 'Album views', video_play: 'Video plays',
  partnership_inquiry: 'Partnership inquiries', contact_submission: 'Contact messages', newsletter_signup: 'Newsletter picks by brand',
}
async function Analytics() {
  const rows = await statTotals(30)
  return (
    <Card title="Last 30 days" note="Visits and clicks on the Fifty Hospitality website. Ticket sales stay in Sales.">
      <dl className="grid gap-x-10 sm:grid-cols-2">{(Object.keys(METRIC_LABEL) as Metric[]).map((m) => <div key={m} className="flex justify-between gap-4 border-t border-zinc-800 py-2 text-sm"><dt className="text-zinc-300">{METRIC_LABEL[m]}</dt><dd className="tabular-nums">{rows.filter((r) => r.metric === m).reduce((a, r) => a + r.total, 0).toLocaleString('en-US')}</dd></div>)}</dl>
    </Card>
  )
}
