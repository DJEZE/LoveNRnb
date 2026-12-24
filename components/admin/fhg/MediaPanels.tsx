'use client'

import { useMemo, useState } from 'react'
import { MultiImageUpload } from '@/components/admin/MultiImageUpload'
import { OWNER_SLUGS, ownerName, VIDEO_CATEGORIES, VIDEO_CATEGORY_LABEL } from '@/lib/fhg/brands'
import { addPhotosAction, addVideoAction, orderAlbumsAction, orderMediaAction, removeAddedAction, saveAlbumAction, updateMediaAction, type MediaPatch } from '@/lib/fhg/admin-actions'
import type { Album, MediaItem } from '@/lib/fhg/library'
import { btn, btn2, Card, Choice, FileField, ImageField, input, Note, Sortable, Text, thumb, Tick, useSave, type LibPhoto } from './fields'

const brandOptions = OWNER_SLUGS.map((o) => [o, ownerName(o)] as const)
const pic = (i: MediaItem) => (i.kind === 'photo' ? thumb(i.src!) : i.thumb ?? (i.youtubeId ? `https://i.ytimg.com/vi/${i.youtubeId}/mqdefault.jpg` : ''))
const ref = (i: MediaItem) => ({ key: i.key, kind: i.kind })

/** Photos or videos: filter, select several, hide, feature, reorder, edit details. */
export function MediaPanel({ kind, items, albums }: { kind: 'photo' | 'video'; items: MediaItem[]; albums: Album[] }) {
  const [brand, setBrand] = useState(''), [album, setAlbum] = useState(''), [show, setShow] = useState('all'), [chosen, setChosen] = useState<Set<string>>(new Set()), [edit, setEdit] = useState<MediaItem | null>(null), [order, setOrder] = useState<MediaItem[] | null>(null), [limit, setLimit] = useState(60)
  const a = useSave()
  const found = useMemo(() => items.filter((i) => i.kind === kind && (!brand || (i.brands as string[]).includes(brand)) && (!album || i.albums.includes(album)) && (show === 'all' || (show === 'hidden' ? i.hidden : show === 'featured' ? i.featured : show === 'homepage' ? i.homepage : !i.hidden))), [items, kind, brand, album, show])
  const picked = items.filter((i) => chosen.has(i.key))
  const apply = (p: MediaPatch) => a.run(() => updateMediaAction(picked.map(ref), p), () => setChosen(new Set()))
  const flip = (k: string) => { const n = new Set(chosen); if (!n.delete(k)) n.add(k); setChosen(n) }
  return (
    <Card title={kind === 'photo' ? 'Media library' : 'Video library'} note="Everything here comes from your brand websites or was added below. Hiding an item takes it off Fifty Hospitality and leaves it on its own site.">
      <div className="grid gap-3 sm:grid-cols-3">
        <Choice label="Brand" value={brand} onChange={setBrand} options={[['', 'All brands'], ...brandOptions]} />
        {kind === 'photo' ? <Choice label="Album" value={album} onChange={setAlbum} options={[['', 'All albums'], ...albums.map((x) => [x.slug, x.title] as const)]} /> : null}
        <Choice label="Show" value={show} onChange={setShow} options={[['all', 'Everything'], ['visible', 'On the website'], ['hidden', 'Hidden'], ['featured', 'Featured'], ...(kind === 'photo' ? [['homepage', 'Homepage picks'] as const] : [])]} />
      </div>
      <div className="my-4 flex min-h-10 flex-wrap items-center gap-2 text-sm text-zinc-300">
        {chosen.size ? (
          <>
            <span className="mr-2">{chosen.size} selected</span>
            <button type="button" className={btn2} disabled={a.busy} onClick={() => apply({ hidden: true })}>Hide</button><button type="button" className={btn2} disabled={a.busy} onClick={() => apply({ hidden: false })}>Show</button>
            <button type="button" className={btn2} disabled={a.busy} onClick={() => apply({ featured: true })}>Feature</button><button type="button" className={btn2} disabled={a.busy} onClick={() => apply({ featured: false })}>Unfeature</button>
            {kind === 'photo' ? <><button type="button" className={btn2} disabled={a.busy} onClick={() => apply({ homepage: true })}>Put on homepage</button><button type="button" className={btn2} disabled={a.busy} onClick={() => apply({ homepage: false })}>Take off homepage</button></> : null}
            <button type="button" className="ml-2 underline" onClick={() => setChosen(new Set())}>Clear</button>
          </>
        ) : order ? (
          <><button type="button" className={btn} disabled={a.busy} onClick={() => a.run(() => orderMediaAction(order.map(ref)), () => setOrder(null))}>Save order</button><button type="button" className={btn2} onClick={() => setOrder(null)}>Cancel</button><span>Drag, or use the arrows.</span></>
        ) : <><span>{found.length} {kind === 'photo' ? 'photos' : 'videos'}</span>{found.length > 1 ? <button type="button" className={btn2} onClick={() => setOrder(found.slice(0, 200))}>Change order</button> : null}</>}
        <Note msg={a.msg} />
      </div>
      {edit ? <EditItem key={edit.key} item={edit} albums={albums} onDone={() => setEdit(null)} /> : null}
      {order ? <Sortable grid items={order} id={(i) => i.key} onChange={setOrder} render={(i) => <Tile i={i} />} /> : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {found.slice(0, limit).map((i) => (
            <li key={i.key} className={`rounded-lg border bg-zinc-950 p-2 ${chosen.has(i.key) ? 'border-white' : 'border-zinc-800'}`}>
              <button type="button" onClick={() => flip(i.key)} aria-pressed={chosen.has(i.key)} aria-label={`Select ${i.title}`} className="block w-full text-left"><Tile i={i} /></button>
              <button type="button" className="mt-1 min-h-9 text-sm text-zinc-200 underline" onClick={() => setEdit(i)}>Edit details</button>
            </li>
          ))}
        </ul>
      )}
      {!order && found.length > limit ? <button type="button" className={`${btn2} mt-4`} onClick={() => setLimit(limit + 60)}>Show more</button> : null}
    </Card>
  )
}
function Tile({ i }: { i: MediaItem }) {
  const flags = [i.hidden ? 'Hidden' : null, i.featured ? 'Featured' : null, i.homepage ? 'Homepage' : null].filter(Boolean).join(', ')
  return <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={pic(i)} alt={i.alt} loading="lazy" draggable={false} className={`aspect-[4/3] w-full rounded bg-zinc-800 object-cover ${i.hidden ? 'opacity-35' : ''}`} /><span className="mt-2 block truncate text-sm">{i.title}</span><span className="block truncate text-xs text-zinc-400">{i.brands.map(ownerName).join(', ')} · {i.source}</span>{flags ? <span className="block text-xs text-amber-300">{flags}</span> : null}</>
}
function EditItem({ item, albums, onDone }: { item: MediaItem; albums: Album[]; onDone: () => void }) {
  const [v, setV] = useState({ title: item.title, alt: item.alt, description: item.description ?? '', photographer: item.photographer ?? '', category: item.category ?? '', city: item.city ?? '', venue: item.venue ?? '', date: item.date ?? '', thumb: item.thumb ?? '', brands: item.brands as string[], albums: item.albums })
  const a = useSave(), r = useSave()
  const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])
  // Only what was changed is saved, so the rest keeps following the brand site.
  function changed(): MediaPatch {
    const was = { title: item.title, alt: item.alt, description: item.description ?? '', photographer: item.photographer ?? '', category: item.category ?? '', city: item.city ?? '', venue: item.venue ?? '', date: item.date ?? '', thumb: item.thumb ?? '', brands: item.brands as string[], albums: item.albums }
    return Object.fromEntries(Object.entries(v).filter(([k, x]) => JSON.stringify(x) !== JSON.stringify(was[k as keyof typeof was])))
  }
  return (
    <div className="mb-5 rounded-lg border border-zinc-600 bg-zinc-950 p-4">
      <div className="grid gap-4 lg:grid-cols-[14rem_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pic(item)} alt="" className="w-full rounded object-contain" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Text label="Title" value={v.title} onChange={(title) => setV({ ...v, title })} />
          {item.kind === 'photo' ? <Text label="Description for screen readers" value={v.alt} onChange={(alt) => setV({ ...v, alt })} /> : <Choice label="Category" value={v.category} onChange={(category) => setV({ ...v, category })} options={[['', 'None'], ...VIDEO_CATEGORIES.map((c) => [c, VIDEO_CATEGORY_LABEL[c]] as const)]} />}
          <div className="sm:col-span-2"><Text area label="Description" value={v.description} onChange={(description) => setV({ ...v, description })} /></div>
          <Text label={item.kind === 'photo' ? 'Photographer' : 'Filmed by'} value={v.photographer} onChange={(photographer) => setV({ ...v, photographer })} /><Text label="Date" type="date" value={v.date} onChange={(date) => setV({ ...v, date })} />
          <Text label="City" value={v.city} onChange={(city) => setV({ ...v, city })} /><Text label="Venue" value={v.venue} onChange={(venue) => setV({ ...v, venue })} />
          {item.kind === 'video' ? <div className="sm:col-span-2"><ImageField allowEmpty label="Custom thumbnail" value={v.thumb} onChange={(t) => setV({ ...v, thumb: t })} library={[]} /></div> : null}
          <fieldset><legend className="text-sm text-zinc-300">Brands</legend>{brandOptions.map(([o, l]) => <Tick key={o} label={l} value={v.brands.includes(o)} onChange={() => setV({ ...v, brands: flip(v.brands, o) })} />)}</fieldset>
          <fieldset className="max-h-72 overflow-y-auto"><legend className="text-sm text-zinc-300">Albums</legend>{albums.map((x) => <Tick key={x.slug} label={x.title} value={v.albums.includes(x.slug)} onChange={() => setV({ ...v, albums: flip(v.albums, x.slug) })} />)}</fieldset>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className={btn} disabled={a.busy} onClick={() => { const p = changed(); if (Object.keys(p).length === 0) return onDone(); a.run(() => updateMediaAction([ref(item)], p), onDone) }}>Save</button><button type="button" className={btn2} onClick={onDone}>Close</button>
        {item.source === 'Added here' ? <button type="button" className={btn2} disabled={r.busy} onClick={() => { if (window.confirm('Remove this from the library?')) r.run(() => removeAddedAction(item.key), onDone) }}>Remove</button> : null}
        <Note msg={a.msg ?? r.msg} />
      </div>
    </div>
  )
}

export function AddPhotos({ albums }: { albums: Album[] }) {
  const [urls, setUrls] = useState<string[]>([]), [brand, setBrand] = useState('fifty-hospitality'), [album, setAlbum] = useState(''), [credit, setCredit] = useState('')
  const a = useSave()
  return (
    <Card title="Add photos" note="Only for photos that are not on a brand website yet. Photos published on a brand site show up here on their own.">
      <div className="mb-4 grid gap-3 sm:grid-cols-3"><Choice label="Brand" value={brand} onChange={setBrand} options={brandOptions} /><Choice label="Album" value={album} onChange={setAlbum} options={[['', 'No album'], ...albums.map((x) => [x.slug, x.title] as const)]} /><Text label="Photographer (optional)" value={credit} onChange={setCredit} /></div>
      <MultiImageUpload label="Photos" images={urls} onChange={setUrls} />
      <div className="mt-4 flex items-center gap-4"><button type="button" className={btn} disabled={a.busy || urls.length === 0} onClick={() => a.run(() => addPhotosAction({ urls, brand, album, photographer: credit }), () => setUrls([]))}>Add to library</button><Note msg={a.msg} /></div>
    </Card>
  )
}
export function AddVideo() {
  const blank = { url: '', title: '', brand: 'lovenrnb', category: '', description: '' }
  const [v, setV] = useState(blank)
  const a = useSave()
  return (
    <Card title="Add a video" note="Paste any YouTube link: a video, a Short or a share link. No key needed.">
      <div className="grid gap-3 sm:grid-cols-2">
        <FileField accept="video" label="YouTube link" value={v.url} onChange={(url) => setV({ ...v, url })} hint="Or upload an MP4." /><Text label="Title (leave empty to use YouTube's)" value={v.title} onChange={(title) => setV({ ...v, title })} />
        <Choice label="Brand" value={v.brand} onChange={(brand) => setV({ ...v, brand })} options={brandOptions} /><Choice label="Category" value={v.category} onChange={(category) => setV({ ...v, category })} options={[['', 'None'], ...VIDEO_CATEGORIES.map((c) => [c, VIDEO_CATEGORY_LABEL[c]] as const)]} />
        <div className="sm:col-span-2"><Text area label="Description (optional)" value={v.description} onChange={(description) => setV({ ...v, description })} /></div>
      </div>
      <div className="mt-4 flex items-center gap-4"><button type="button" className={btn} disabled={a.busy || !v.url} onClick={() => a.run(() => addVideoAction(v), () => setV(blank))}>Add video</button><Note msg={a.msg} /></div>
    </Card>
  )
}

export function AlbumsPanel({ albums, items, events }: { albums: Album[]; items: MediaItem[]; events: { id: string; name: string }[] }) {
  const [list, setList] = useState(albums), [edit, setEdit] = useState<Album | 'new' | null>(null)
  const a = useSave()
  const names = albums.map((x) => `${x.slug}${x.title}${x.hidden}${x.featured}${x.count}`).join()
  const [seen, setSeen] = useState(names)
  if (seen !== names) { setSeen(names); setList(albums) }
  return (
    <>
      <Card title="Photo albums" note="Brand site albums appear on their own. Drag to change the order.">
        <button type="button" className={`${btn} mb-4`} onClick={() => setEdit('new')}>New album</button>
        {edit ? <AlbumForm key={edit === 'new' ? 'new' : edit.slug} album={edit === 'new' ? null : edit} photos={edit === 'new' ? [] : items.filter((i) => i.kind === 'photo' && i.albums.includes(edit.slug)).map((i) => ({ src: i.src!, alt: i.alt }))} events={events} onDone={() => setEdit(null)} /> : null}
        <Sortable items={list} id={(x) => x.slug} onChange={setList} render={(x) => (
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {x.cover ? <img src={thumb(x.cover)} alt="" draggable={false} className="h-14 w-20 rounded object-cover" /> : <div className="h-14 w-20 rounded bg-zinc-800" />}
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{x.title}</p><p className="text-sm text-zinc-400">{ownerName(x.brand)} · {x.count} photos{x.hidden ? ' · Hidden' : ''}{x.featured ? ' · Featured' : ''}{x.downloads ? ' · Downloads on' : ''}</p></div>
            <button type="button" className={btn2} onClick={() => setEdit(x)}>Edit</button>
          </div>
        )} />
        <div className="mt-4 flex items-center gap-4"><button type="button" className={btn2} disabled={a.busy} onClick={() => a.run(() => orderAlbumsAction(list.map((x) => x.slug)))}>Save order</button><Note msg={a.msg} /></div>
      </Card>
    </>
  )
}
function AlbumForm({ album: x, photos, events, onDone }: { album: Album | null; photos: LibPhoto[]; events: { id: string; name: string }[]; onDone: () => void }) {
  const [v, setV] = useState({ slug: x?.slug ?? '', title: x?.title ?? '', brand: (x?.brand ?? 'lovenrnb') as string, description: x?.description ?? '', cover: x?.cover ?? '', eventId: x?.eventId ?? '', date: x?.date ?? '', venue: x?.venue ?? '', city: x?.city ?? '', photographer: x?.photographer ?? '', downloads: x?.downloads ?? false, hidden: x?.hidden ?? false, featured: x?.featured ?? false })
  const a = useSave()
  return (
    <div className="mb-5 rounded-lg border border-zinc-600 bg-zinc-950 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Text label="Album name" value={v.title} onChange={(title) => setV({ ...v, title })} /><Choice label="Brand" value={v.brand} onChange={(brand) => setV({ ...v, brand })} options={brandOptions} />
        <Text label="Date" type="date" value={v.date} onChange={(date) => setV({ ...v, date })} /><Text label="Photographer" value={v.photographer} onChange={(photographer) => setV({ ...v, photographer })} />
        <Text label="Venue" value={v.venue} onChange={(venue) => setV({ ...v, venue })} /><Text label="City" value={v.city} onChange={(city) => setV({ ...v, city })} />
        <label className="block text-sm text-zinc-300">Linked event<select value={v.eventId} onChange={(e) => setV({ ...v, eventId: e.target.value })} className={input}><option value="">None</option>{events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <Text label="Description" value={v.description} onChange={(description) => setV({ ...v, description })} />
        <div className="sm:col-span-2"><ImageField label="Cover" value={v.cover} onChange={(cover) => setV({ ...v, cover })} library={photos} /></div>
        <div className="flex flex-wrap gap-5 sm:col-span-2"><Tick label="Featured" value={v.featured} onChange={(featured) => setV({ ...v, featured })} /><Tick label="Visitors can download photos" value={v.downloads} onChange={(downloads) => setV({ ...v, downloads })} /><Tick label="Hide this album" value={v.hidden} onChange={(hidden) => setV({ ...v, hidden })} /></div>
      </div>
      <div className="mt-4 flex items-center gap-3"><button type="button" className={btn} disabled={a.busy} onClick={() => a.run(() => saveAlbumAction(v), onDone)}>Save album</button><button type="button" className={btn2} onClick={onDone}>Close</button><Note msg={a.msg} /></div>
    </div>
  )
}
