'use client'

import { useState } from 'react'
import { OWNER_SLUGS, ownerName, FHG_BRANDS, type BrandSlug } from '@/lib/fhg/brands'
import { resetSettingsAction, saveBrandAction, saveSettingsAction } from '@/lib/fhg/admin-actions'
import type { BrandOverride, FhgSettings, Link } from '@/lib/fhg/settings'
import { btn, btn2, Card, Choice, FileField, ImageField, Note, PhotoPicker, Sortable, Text, thumb, Tick, useSave, type LibPhoto } from './fields'

const Save = ({ busy, onClick, msg }: { busy: boolean; onClick: () => void; msg: ReturnType<typeof useSave>['msg'] }) => <div className="mt-5 flex flex-wrap items-center gap-4"><button type="button" className={btn} disabled={busy} onClick={onClick}>{busy ? 'Saving' : 'Save'}</button><Note msg={msg} /></div>

export function HomepagePanel({ s, library }: { s: FhgSettings; library: LibPhoto[] }) {
  const [hero, setHero] = useState(s.hero), [about, setAbout] = useState(s.about), [part, setPart] = useState(s.partnerships), [news, setNews] = useState(s.newsletter), [pick, setPick] = useState(false)
  const a = useSave(), b = useSave(), c = useSave()
  return (
    <>
      <Card title="Hero" note="The first screen of the website.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Text label="Headline, line 1" value={hero.line1} onChange={(line1) => setHero({ ...hero, line1 })} /><Text label="Headline, line 2" value={hero.line2} onChange={(line2) => setHero({ ...hero, line2 })} />
          <div className="sm:col-span-2"><Text area label="Supporting copy" value={hero.copy} onChange={(copy) => setHero({ ...hero, copy })} /></div>
          <Choice label="Background" value={hero.mode} onChange={(m) => setHero({ ...hero, mode: m as typeof hero.mode })} options={[['auto', 'Video on phones, photos on computers'], ['video', 'Video everywhere'], ['slideshow', 'Photos everywhere']]} />
          <FileField accept="video" label="Hero video" value={hero.videoUrl ?? ''} onChange={(videoUrl) => setHero({ ...hero, videoUrl })} hint="Plays muted on a loop. The current film is vertical. Upload a wide one before choosing video everywhere." />
          <ImageField label="Video poster (shows while the video loads)" value={hero.posterUrl ?? ''} onChange={(posterUrl) => setHero({ ...hero, posterUrl })} library={library} />
        </div>
        <p className="mb-2 mt-6 text-sm text-zinc-300">Slideshow photos, in order (up to 8)</p>
        <Sortable grid items={hero.slides} id={(x) => x} onChange={(slides) => setHero({ ...hero, slides })} render={(x) => <div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={thumb(x)} alt="" className="aspect-video w-full rounded object-cover" /><button type="button" disabled={hero.slides.length < 2} className="mt-1 text-xs text-zinc-300 underline disabled:opacity-40" onClick={() => setHero({ ...hero, slides: hero.slides.filter((y) => y !== x) })}>Remove</button></div>} />
        {hero.slides.length < 8 ? <button type="button" className={`${btn2} mt-3`} onClick={() => setPick(!pick)}>Add a photo</button> : null}
        {pick ? <PhotoPicker library={library.filter((p) => !hero.slides.includes(p.src))} onPick={(src) => { setHero({ ...hero, slides: [...hero.slides, src].slice(0, 8) }); setPick(false) }} /> : null}
        <Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveSettingsAction({ hero }))} />
      </Card>
      <Card title="About and founder" note="Used on the homepage, About and Partnerships.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Text label="Heading" value={about.heading} onChange={(heading) => setAbout({ ...about, heading })} /><Text area label="Mission" value={about.mission} onChange={(mission) => setAbout({ ...about, mission })} />
          <Text area label="Paragraph 1" value={about.p1} onChange={(p1) => setAbout({ ...about, p1 })} /><Text area label="Paragraph 2" value={about.p2} onChange={(p2) => setAbout({ ...about, p2 })} />
          <ImageField label="Homepage about photo" value={about.image} onChange={(image) => setAbout({ ...about, image })} library={library} /><ImageField label="Founder photo" value={about.founderPhoto} onChange={(founderPhoto) => setAbout({ ...about, founderPhoto })} library={library} />
          <Text area label="Founder bio 1" value={about.founderBio1} onChange={(founderBio1) => setAbout({ ...about, founderBio1 })} /><Text area label="Founder bio 2" value={about.founderBio2} onChange={(founderBio2) => setAbout({ ...about, founderBio2 })} />
        </div>
        <Save busy={b.busy} msg={b.msg} onClick={() => b.run(() => saveSettingsAction({ about }))} />
      </Card>
      <Card title="Partnerships and newsletter" note="Audience and reach stay off the website until you fill them in with real numbers.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Text label="Partnerships heading" value={part.heading} onChange={(heading) => setPart({ ...part, heading })} /><Text area label="Partnerships copy" value={part.copy} onChange={(copy) => setPart({ ...part, copy })} />
          <Text area label="Audience (optional)" value={part.audience} onChange={(audience) => setPart({ ...part, audience })} /><Text area label="Where we work (optional)" value={part.reach} onChange={(reach) => setPart({ ...part, reach })} />
          <FileField accept="pdf" label="Company deck (PDF)" value={part.deckUrl ?? ''} onChange={(deckUrl) => setPart({ ...part, deckUrl })} hint="Anyone with the link can open it. The download button shows once a deck is saved." /><span />
          <Text label="Newsletter heading" value={news.heading} onChange={(heading) => setNews({ ...news, heading })} /><Text label="Newsletter copy" value={news.copy} onChange={(copy) => setNews({ ...news, copy })} />
        </div>
        <Save busy={c.busy} msg={c.msg} onClick={() => c.run(() => saveSettingsAction({ partnerships: part, newsletter: news }))} />
      </Card>
    </>
  )
}

export function StatsPanel({ s }: { s: FhgSettings }) {
  const [stats, setStats] = useState(s.stats.map((x, i) => ({ ...x, id: String(i) })))
  const a = useSave()
  const set = (id: string, p: Partial<{ value: string; label: string }>) => setStats(stats.map((x) => (x.id === id ? { ...x, ...p } : x)))
  return (
    <Card title="Company statistics" note="Only numbers you can back up. Shown on the homepage, About and Partnerships.">
      <Sortable items={stats} id={(x) => x.id} onChange={setStats} render={(x) => <div className="grid gap-2 sm:grid-cols-[8rem_1fr_auto] sm:items-end"><Text label="Number" value={x.value} onChange={(value) => set(x.id, { value })} /><Text label="Label" value={x.label} onChange={(label) => set(x.id, { label })} /><button type="button" className={btn2} onClick={() => setStats(stats.filter((y) => y.id !== x.id))}>Remove</button></div>} />
      {stats.length < 6 ? <button type="button" className={`${btn2} mt-3`} onClick={() => setStats([...stats, { id: `n${Date.now()}`, value: '', label: '' }])}>Add a statistic</button> : null}
      <Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveSettingsAction({ stats: stats.map(({ value, label }) => ({ value, label })) }))} />
    </Card>
  )
}

export function BrandsPanel({ s, library }: { s: FhgSettings; library: LibPhoto[] }) {
  const [order, setOrder] = useState(s.brandOrder)
  const a = useSave()
  return (
    <>
      <Card title="Order" note="The first brand gets the full width spot on the homepage.">
        <Sortable items={order} id={(x) => x} onChange={setOrder} render={(x) => <span className="px-2 text-sm">{ownerName(x)}{s.brands[x]?.hidden ? ' (hidden)' : ''}</span>} />
        <Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveSettingsAction({ brandOrder: order }))} />
      </Card>
      {order.map((slug) => <BrandForm key={slug} slug={slug} o={s.brands[slug] ?? {}} library={library} />)}
    </>
  )
}
function BrandForm({ slug, o, library }: { slug: BrandSlug; o: BrandOverride; library: LibPhoto[] }) {
  const base = FHG_BRANDS.find((b) => b.slug === slug)!
  const [v, setV] = useState<BrandOverride>({ ...o, description: o.description ?? base.description, socials: o.socials ?? base.socials })
  const a = useSave()
  return (
    <Card title={base.name}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Text area label="Description" value={v.description ?? ''} onChange={(description) => setV({ ...v, description })} />
        <FileField accept="video" label="Preview video (optional, plays on hover)" value={v.video ?? ''} onChange={(video) => setV({ ...v, video })} />
        <ImageField allowEmpty label="Cover photo" value={v.cover ?? ''} onChange={(cover) => setV({ ...v, cover })} library={library} />
        <ImageField allowEmpty label="Logo" value={v.logo ?? ''} onChange={(logo) => setV({ ...v, logo })} library={[]} />
        <div className="sm:col-span-2"><Links label="Social links" links={v.socials ?? []} onChange={(socials) => setV({ ...v, socials })} /></div>
        <Tick label="Hide this brand from the website" value={v.hidden === true} onChange={(hidden) => setV({ ...v, hidden })} />
      </div>
      <Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveBrandAction(slug, v))} />
    </Card>
  )
}
function Links({ label, links, onChange }: { label: string; links: Link[]; onChange: (l: Link[]) => void }) {
  const set = (i: number, p: Partial<Link>) => onChange(links.map((x, n) => (n === i ? { ...x, ...p } : x)))
  return (
    <div><p className="mb-2 text-sm text-zinc-300">{label}</p>
      {links.map((l, i) => <div key={i} className="mb-2 grid gap-2 sm:grid-cols-[10rem_1fr_auto]"><input aria-label="Name" placeholder="Instagram" value={l.label} onChange={(e) => set(i, { label: e.target.value })} className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm" /><input aria-label="Link" placeholder="https://" value={l.href} onChange={(e) => set(i, { href: e.target.value })} className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm" /><button type="button" className={btn2} onClick={() => onChange(links.filter((_, n) => n !== i))}>Remove</button></div>)}
      <button type="button" className={btn2} onClick={() => onChange([...links, { label: '', href: '' }])}>Add a link</button>
    </div>
  )
}

export function SocialPanel({ s }: { s: FhgSettings }) {
  const [socials, setSocials] = useState(s.socials)
  const a = useSave()
  return <Card title="Fifty Hospitality Group social links" note="Shown in the footer. Each brand's own links are under Brands."><Links label="Links" links={socials} onChange={setSocials} /><Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveSettingsAction({ socials }))} /></Card>
}
export function SeoPanel({ s, library }: { s: FhgSettings; library: LibPhoto[] }) {
  const [seo, setSeo] = useState(s.seo)
  const a = useSave()
  return <Card title="Search and sharing" note="How the homepage looks on Google and when someone texts the link."><div className="grid gap-4"><Text label="Homepage title" value={seo.title} onChange={(title) => setSeo({ ...seo, title })} /><Text area label="Description" value={seo.description} onChange={(description) => setSeo({ ...seo, description })} /><ImageField label="Share picture" value={seo.image} onChange={(image) => setSeo({ ...seo, image })} library={library} /></div><Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveSettingsAction({ seo }))} /></Card>
}
export function WebsitePanel({ s }: { s: FhgSettings }) {
  const [contact, setContact] = useState(s.contact)
  const a = useSave(), r = useSave()
  return (
    <>
      <Card title="Contact information"><div className="grid gap-4 sm:grid-cols-3"><Text label="Email" type="email" value={contact.email} onChange={(email) => setContact({ ...contact, email })} /><Text label="Phone (optional)" value={contact.phone} onChange={(phone) => setContact({ ...contact, phone })} /><Text label="City" value={contact.city} onChange={(city) => setContact({ ...contact, city })} /></div><Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveSettingsAction({ contact }))} /></Card>
      <Card title="Start over" note="Puts all wording, pictures, order and links back to the original. Photos, albums, videos, inquiries and subscribers are not touched."><button type="button" className={btn2} disabled={r.busy} onClick={() => { if (window.confirm('Put all website wording and pictures back to the original?')) r.run(resetSettingsAction, () => window.location.reload()) }}>Reset website settings</button><div className="mt-2"><Note msg={r.msg} /></div></Card>
    </>
  )
}

export function EventsPanel({ s, events }: { s: FhgSettings; events: { id: string; name: string; when: string; where: string; host: string }[] }) {
  const [hidden, setHidden] = useState(new Set(s.events.hidden)), [featured, setFeatured] = useState(new Set(s.events.featured))
  const a = useSave()
  const flip = (set: Set<string>, id: string) => { const n = new Set(set); if (!n.delete(id)) n.add(id); return n }
  return (
    <Card title="Event visibility" note="Only published events are here. Hiding one takes it off Fifty Hospitality only; tickets and the other websites keep working. Weekly Fridays always show as one card.">
      {events.length === 0 ? <p className="text-sm text-zinc-400">No upcoming published events.</p> : <ul className="divide-y divide-zinc-800">{events.map((e) => <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold">{e.name}</p><p className="text-sm text-zinc-400">{e.when} · {e.where} · {e.host}</p></div><div className="flex gap-5"><Tick label="Featured" value={featured.has(e.id)} onChange={() => setFeatured(flip(featured, e.id))} /><Tick label="Hidden" value={hidden.has(e.id)} onChange={() => setHidden(flip(hidden, e.id))} /></div></li>)}</ul>}
      <Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveSettingsAction({ events: { hidden: [...hidden], featured: [...featured] } }))} />
    </Card>
  )
}

export function SourcesPanel({ s, sync }: { s: FhgSettings; sync: () => Promise<{ ok: boolean; message: string }> }) {
  const [list, setList] = useState(s.youtubeSources)
  const a = useSave(), b = useSave()
  const set = (i: number, p: Partial<(typeof list)[number]>) => setList(list.map((x, n) => (n === i ? { ...x, ...p } : x)))
  return (
    <Card title="Connected YouTube channels and playlists" note="New public videos come in once a day on their own. Close Quarterz is already connected through its own page.">
      {list.map((x, i) => (
        <div key={i} className="mb-3 grid gap-2 sm:grid-cols-[8rem_1fr_12rem_auto] sm:items-end">
          <Choice label="Type" value={x.type} onChange={(t) => set(i, { type: t as 'channel' | 'playlist' })} options={[['channel', 'Channel'], ['playlist', 'Playlist']]} />
          <Text label={x.type === 'channel' ? 'Channel, like @lovenrnbfest' : 'Playlist ID or link'} value={x.id} onChange={(id) => set(i, { id: id.match(/[?&]list=([\w-]+)/)?.[1] ?? id.match(/youtube\.com\/(@[\w.-]+)/)?.[1] ?? id })} />
          <Choice label="Brand" value={x.brand} onChange={(brand) => set(i, { brand: brand as typeof x.brand })} options={OWNER_SLUGS.map((o) => [o, ownerName(o)] as const)} />
          <button type="button" className={btn2} onClick={() => setList(list.filter((_, n) => n !== i))}>Remove</button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2"><button type="button" className={btn2} onClick={() => setList([...list, { type: 'channel', id: '', brand: 'lovenrnb', category: null }])}>Add a source</button><button type="button" className={btn2} disabled={b.busy} onClick={() => b.run(sync)}>{b.busy ? 'Checking YouTube' : 'Check YouTube now'}</button></div>
      <div className="mt-2"><Note msg={b.msg} /></div>
      <Save busy={a.busy} msg={a.msg} onClick={() => a.run(() => saveSettingsAction({ youtubeSources: list }))} />
    </Card>
  )
}
