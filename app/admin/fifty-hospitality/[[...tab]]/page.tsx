import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card, type LibPhoto } from '@/components/admin/fhg/fields'
import { InquiryRow } from '@/components/admin/fhg/InquiryRow'
import { AddPhotos, AddVideo, AlbumsPanel, MediaPanel } from '@/components/admin/fhg/MediaPanels'
import { BrandsPanel, EventsPanel, HomepagePanel, SeoPanel, SocialPanel, SourcesPanel, StatsPanel, WebsitePanel } from '@/components/admin/fhg/SettingsPanels'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { syncNowAction } from '@/lib/fhg/admin-actions'
import { FHG_BRANDS, ownerName } from '@/lib/fhg/brands'
import { loadSiteEvents } from '@/lib/fhg/events'
import { loadSettingsFresh, sanitizeSettings, type FhgSettings } from '@/lib/fhg/settings'
import { fhgReady, INQUIRY_STATUS_LABEL, INQUIRY_STATUSES, listInquiries, loadLibraryFresh, statTotals, type Metric } from '@/lib/fhg/store'
import { listSubscribers } from '@/lib/fhg/subscribers'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
export const metadata: Metadata = { title: 'Fifty Hospitality admin', robots: { index: false } }

const TABS = [
  ['', 'Dashboard'], ['homepage', 'Homepage'], ['brands', 'Brands'], ['events', 'Events'], ['media', 'Media library'], ['albums', 'Albums'], ['videos', 'Videos'], ['featured', 'Featured'], ['statistics', 'Statistics'],
  ['partnerships', 'Partnership inquiries'], ['contact', 'Contact inquiries'], ['subscribers', 'Subscribers'], ['social', 'Social links'], ['seo', 'SEO'], ['website', 'Website settings'], ['analytics', 'Analytics'],
] as const

const when = (d: Date) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)

export default async function FhgAdmin({ params }: { params: Promise<{ tab?: string[] }> }) {
  await requireAdminPage()
  const tab = (await params).tab?.[0] ?? ''
  if (!TABS.some(([k]) => k === tab)) notFound()
  const [ready, settings] = await Promise.all([fhgReady(), loadSettingsFresh().catch(() => sanitizeSettings(null))])
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Fifty Hospitality</h1><Link href="/fiftyhospitality" className="text-sm underline underline-offset-4">Open the website</Link></div>
      {!ready ? <p className="mt-4 rounded-lg border border-amber-700 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">Run the Fifty Hospitality SQL in Neon to turn on the media controls, inquiries, subscribers and analytics. The website already works without it.</p> : null}
      <nav aria-label="Fifty Hospitality admin" className="my-6 flex flex-wrap gap-2">{TABS.map(([k, l]) => <Link key={k} href={`/admin/fifty-hospitality${k ? `/${k}` : ''}`} aria-current={tab === k ? 'page' : undefined} className={`inline-flex min-h-9 items-center rounded-full px-3 text-sm ${tab === k ? 'bg-white text-black' : 'bg-zinc-900 text-zinc-300 hover:text-white'}`}>{l}</Link>)}</nav>
      {await panel(tab, settings)}
    </div>
  )
}

async function panel(tab: string, s: FhgSettings) {
  if (tab === 'statistics') return <StatsPanel s={s} />
  if (tab === 'social') return <SocialPanel s={s} />
  if (tab === 'website') return <WebsitePanel s={s} />
  if (tab === 'partnerships' || tab === 'contact') return <Inquiries kind={tab === 'contact' ? 'contact' : 'partnership'} />
  if (tab === 'subscribers') return <Subscribers />
  if (tab === 'analytics') return <Analytics />
  // Hidden events stay in this list so they can be shown again.
  const events = tab === 'events' || tab === 'albums' || tab === '' ? await loadSiteEvents({ ...s, events: { hidden: [], featured: s.events.featured }, brands: {} }) : []
  if (tab === 'events') return <EventsPanel s={s} events={events.map((e) => ({ id: e.id, name: e.name, when: `${e.day}, ${e.time}`, where: `${e.venue}, ${e.city}`, host: e.hostedBy }))} />
  const lib = await loadLibraryFresh()
  const photos: LibPhoto[] = lib.items.filter((i) => i.kind === 'photo').map((i) => ({ src: i.src!, alt: i.alt }))
  if (tab === 'homepage') return <HomepagePanel s={s} library={photos} />
  if (tab === 'brands') return <BrandsPanel s={s} library={photos} />
  if (tab === 'seo') return <SeoPanel s={s} library={photos} />
  if (tab === 'media') return <><MediaPanel kind="photo" items={lib.items} albums={lib.albums} /><AddPhotos albums={lib.albums} /></>
  if (tab === 'albums') return <AlbumsPanel albums={lib.albums} items={lib.items} events={events.map((e) => ({ id: e.id, name: e.name }))} />
  if (tab === 'videos') return <><AddVideo /><MediaPanel kind="video" items={lib.items} albums={lib.albums} /><SourcesPanel s={s} sync={syncNowAction} /></>
  if (tab === 'featured') {
    const f = lib.items.filter((i) => i.featured || i.homepage)
    return f.length ? <><MediaPanel kind="photo" items={f} albums={lib.albums} /><MediaPanel kind="video" items={f} albums={lib.albums} /></> : <Card title="Featured content" note="Nothing is picked yet, so the website chooses: the strongest known photos and the newest full length video. Select photos in Media library and press Put on homepage, or select a video in Videos and press Feature."><Link className="underline" href="/admin/fifty-hospitality/media">Open the media library</Link></Card>
  }
  return <Dashboard lib={lib} events={events.length} />
}

async function Dashboard({ lib, events }: { lib: Awaited<ReturnType<typeof loadLibraryFresh>>; events: number }) {
  const [partners, contacts, subs] = await Promise.all([listInquiries('partnership'), listInquiries('contact'), listSubscribers()])
  const n = (kind: 'photo' | 'video', brand: string) => lib.items.filter((i) => i.kind === kind && (i.brands as string[]).includes(brand)).length
  const facts: [string, number, string][] = [
    ['New partnership inquiries', partners.filter((p) => p.status === 'new').length, 'partnerships'], ['New contact messages', contacts.filter((p) => p.status === 'new').length, 'contact'], ['Subscribers', subs.length, 'subscribers'], ['Upcoming events', events, 'events'],
  ]
  return (
    <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{facts.map(([l, v, href]) => <Link key={l} href={`/admin/fifty-hospitality/${href}`} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 hover:border-zinc-500"><p className="text-3xl font-bold tabular-nums">{v}</p><p className="mt-1 text-sm text-zinc-400">{l}</p></Link>)}</div>
      <Card title="Connected media" note="Counted from what the brand websites have right now.">
        <table className="w-full max-w-xl text-left text-sm"><thead className="text-zinc-400"><tr><th className="py-2 font-normal">Brand</th><th className="font-normal">Photos</th><th className="font-normal">Videos</th></tr></thead><tbody>{[...FHG_BRANDS.map((b) => b.slug as string), 'fifty-hospitality'].map((b) => <tr key={b} className="border-t border-zinc-800"><td className="py-2">{ownerName(b)}</td><td className="tabular-nums">{n('photo', b)}</td><td className="tabular-nums">{n('video', b)}</td></tr>)}</tbody></table>
      </Card>
    </>
  )
}

async function Inquiries({ kind }: { kind: 'partnership' | 'contact' }) {
  const list = await listInquiries(kind)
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
    <>
      <p className="mb-4 max-w-2xl text-sm text-zinc-400">Last 30 days on the Fifty Hospitality website. Ticket sales stay in Sales, where orders that came from this site carry its name.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {(Object.keys(METRIC_LABEL) as Metric[]).map((m) => {
          const list = rows.filter((r) => r.metric === m)
          return <Card key={m} title={`${METRIC_LABEL[m]}: ${list.reduce((a, r) => a + r.total, 0).toLocaleString('en-US')}`}>{list.length ? <ol className="text-sm">{list.slice(0, 8).map((r) => <li key={r.key} className="flex justify-between gap-4 border-t border-zinc-800 py-1.5"><span className="truncate text-zinc-300">{r.key}</span><span className="tabular-nums">{r.total}</span></li>)}</ol> : <p className="text-sm text-zinc-500">Nothing yet.</p>}</Card>
        })}
      </div>
    </>
  )
}
