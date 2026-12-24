'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Photo } from '@/lib/fhg/view'
import { FLink, useBase, useLayer } from './base'
import { Cover, Whole } from './Pic'
import { btnLine } from './ui'

const COLS = [{ n: 2, show: 'flex min-[900px]:hidden' }, { n: 3, show: 'hidden min-[900px]:flex min-[1500px]:hidden' }, { n: 4, show: 'hidden min-[1500px]:flex' }]
const ratio = (p: Photo) => (p.w && p.h ? p.h / p.w : 1.25)
/** Each photo goes to the shortest column, so they read across and the columns end close to level. */
function split(page: Photo[], n: number): number[][] {
  const cols = Array.from({ length: n }, () => ({ h: 0, at: [] as number[] }))
  page.forEach((p, i) => { const c = cols.reduce((a, b) => (b.h < a.h - 0.01 ? b : a)); c.at.push(i); c.h += ratio(p) })
  return cols.map((c) => c.at)
}

/** Photos at their own shape in columns. Each loaded page keeps its own columns, so nothing already on screen moves. */
export function Masonry({ photos, onOpen, batch = 24 }: { photos: Photo[]; onOpen: (i: number) => void; batch?: number }) {
  // The page arrives with a layout for every screen size; the browser then keeps only the one it shows.
  const [only, setOnly] = useState<number | null>(null)
  useEffect(() => {
    const pick = () => setOnly(window.innerWidth >= 1500 ? 4 : window.innerWidth >= 900 ? 3 : 2)
    pick(); window.addEventListener('resize', pick)
    return () => window.removeEventListener('resize', pick)
  }, [])
  const pages = Array.from({ length: Math.ceil(photos.length / batch) }, (_, i) => photos.slice(i * batch, (i + 1) * batch))
  return (
    <div className="grid gap-[clamp(0.5rem,1vw,1rem)]">
      {pages.map((page, p) => COLS.filter((c) => !only || c.n === only).map((c) => (
        <div key={`${p}-${c.n}`} className={`${c.show} gap-[clamp(0.5rem,1vw,1rem)]`}>
          {split(page, c.n).map((col, k) => (
            <div key={k} className="flex min-w-0 flex-1 flex-col gap-[clamp(0.5rem,1vw,1rem)]">
              {col.map((i) => { const x = page[i]; return (
                <button key={x.key} type="button" onClick={() => onOpen(p * batch + i)} aria-label={`Open photo: ${x.alt}`} style={{ aspectRatio: 1 / ratio(x) }} className="fhg-zoom relative block w-full flex-auto overflow-hidden bg-[#121214]">
                  <Cover src={x.src} alt="" sizes="(min-width: 1500px) 25vw, (min-width: 900px) 33vw, 50vw" position="50% 30%" />
                </button>
              ) })}
            </div>
          ))}
        </div>
      )))}
    </div>
  )
}

/** A fixed set of photos with the full screen viewer. */
export function PhotoSet({ photos }: { photos: Photo[] }) {
  const [at, setAt] = useState<number | null>(null)
  return <><Masonry photos={photos} onOpen={setAt} />{at !== null ? <Lightbox photos={photos} total={photos.length} at={at} setAt={setAt} /> : null}</>
}

type Facets = { brands: { slug: string; name: string }[]; cities: string[]; years: string[]; albums: { slug: string; title: string }[] }
type Filter = { brand: string; city: string; year: string; album: string }
const NONE: Filter = { brand: '', city: '', year: '', album: '' }

/** The gallery page: filters, more photos on request, and the viewer. */
export function GalleryBrowser({ first, total: firstTotal, facets }: { first: Photo[]; total: number; facets: Facets }) {
  const [filter, setFilter] = useState<Filter>(NONE)
  const [photos, setPhotos] = useState(first)
  const [total, setTotal] = useState(firstTotal)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [at, setAt] = useState<number | null>(null)
  const run = useRef(0)

  const load = useCallback(async (f: Filter, offset: number) => {
    const id = ++run.current
    setState('loading')
    try {
      const q = new URLSearchParams({ offset: String(offset), ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })
      const res = await fetch(`/api/fhg/media?${q}`)
      if (!res.ok) throw new Error()
      const data = (await res.json()) as { total: number; photos: Photo[] }
      if (id !== run.current) return
      setTotal(data.total)
      setPhotos((have) => (offset === 0 ? data.photos : [...have, ...data.photos.filter((p) => !have.some((h) => h.key === p.key))]))
      setState('idle')
    } catch { if (id === run.current) setState('error') }
  }, [])

  function change(next: Partial<Filter>) {
    const f = { ...filter, ...next }
    setFilter(f)
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v))
    window.history.replaceState(window.history.state, '', q.size ? `?${q}` : window.location.pathname)
    void load(f, 0)
  }
  // A shared link can carry its filters.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const f = { brand: q.get('brand') ?? '', city: q.get('city') ?? '', year: q.get('year') ?? '', album: q.get('album') ?? '' }
    if (Object.values(f).some(Boolean)) { setFilter(f); void load(f, 0) }
  }, [load])

  const more = photos.length < total
  return (
    <div>
      <div className="mb-8 grid grid-cols-2 gap-x-6 gap-y-4 lg:flex lg:flex-wrap lg:items-end">
        <Pick label="Brand" all="All Brands" value={filter.brand} onChange={(brand) => change({ brand, album: '' })} options={facets.brands.map((b) => [b.slug, b.name])} />
        <Pick label="City" all="All cities" value={filter.city} onChange={(city) => change({ city })} options={facets.cities.map((c) => [c, c])} />
        <Pick label="Year" all="All years" value={filter.year} onChange={(year) => change({ year })} options={facets.years.map((y) => [y, y])} />
        <Pick label="Event" all="All events" value={filter.album} onChange={(album) => change({ album })} options={facets.albums.map((a) => [a.slug, a.title])} />
        <p aria-live="polite" className="col-span-2 font-body text-sm text-white/60 lg:ml-auto lg:pb-3">{total} {total === 1 ? 'photo' : 'photos'}{Object.values(filter).some(Boolean) ? <button type="button" onClick={() => change(NONE)} className="fhg-line ml-4 text-white">Clear filters</button> : null}</p>
      </div>
      <div className={`transition-opacity duration-300 ${state === 'loading' ? 'opacity-60' : ''}`}><Masonry photos={photos} onOpen={setAt} /></div>
      {photos.length === 0 && state === 'idle' ? <p className="border-t border-white/20 py-12 font-body text-lg text-white/70">No published photos match these filters yet.</p> : null}
      {state === 'error' ? <p role="alert" className="py-6 font-body text-base">Photos did not load. <button type="button" className="fhg-line" onClick={() => void load(filter, photos.length === total ? 0 : photos.length)}>Try again</button></p> : null}
      {more ? <div className="mt-12 text-center"><button type="button" disabled={state === 'loading'} onClick={() => void load(filter, photos.length)} className={btnLine}>{state === 'loading' ? 'Loading' : 'Show more photos'}</button></div> : null}
      {at !== null && photos[at] ? <Lightbox photos={photos} total={total} at={at} setAt={setAt} onNearEnd={() => { if (more && state === 'idle') void load(filter, photos.length) }} /> : null}
    </div>
  )
}

export function Pick({ label, all, value, onChange, options }: { label: string; all: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="block min-w-0 lg:w-52">
      <span className="font-body text-sm text-white/60">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="fhg-field font-body">
        <option value="">{all}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

/** Full screen viewer: arrows, swipe, share, credits. */
export function Lightbox({ photos, total, at, setAt, onNearEnd }: { photos: Photo[]; total: number; at: number; setAt: (n: number | null) => void; onNearEnd?: () => void }) {
  const base = useBase()
  const [shared, setShared] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setAt(null), [setAt])
  const go = useCallback((step: number) => setAt((at + step + photos.length) % photos.length), [at, photos.length, setAt])
  useLayer(true, close)
  useEffect(() => { closeRef.current?.focus() }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go])
  useEffect(() => { setShared(false); if (at >= photos.length - 4) onNearEnd?.() }, [at]) // eslint-disable-line react-hooks/exhaustive-deps

  const p = photos[at], next = photos[(at + 1) % photos.length]
  async function share() {
    const url = `${window.location.origin}${base}${p.album ? `/gallery/${p.album}` : '/gallery'}`
    try {
      if (navigator.share) await navigator.share({ title: p.title, url })
      else { await navigator.clipboard.writeText(url); setShared(true) }
    } catch { /* closed the share sheet */ }
  }
  const control = 'min-h-11 font-body text-sm text-white/85 hover:text-white'
  return (
    <div data-fhg-layer role="dialog" aria-modal="true" aria-label="Photo viewer" className="fhg-fade fixed inset-0 z-[80] flex flex-col bg-black">
      <div className="flex items-center justify-between gap-6 px-5 pt-2 sm:px-8">
        <p className="font-body text-sm tabular-nums text-white/70">{at + 1} / {total}</p>
        <div className="flex items-center gap-6">
          <button type="button" onClick={share} className={control}>{shared ? 'Link copied' : 'Share'}</button>
          {p.download ? <a href={p.src} download className={`${control} inline-flex items-center`}>Download</a> : null}
          <button ref={closeRef} type="button" onClick={close} className={`${control} font-semibold`}>Close</button>
        </div>
      </div>
      <div
        className="relative min-h-0 flex-1 touch-pan-y select-none"
        onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY } }}
        onPointerUp={(e) => {
          const s = start.current; start.current = null
          if (!s) return
          const dx = e.clientX - s.x
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(dx < 0 ? 1 : -1)
        }}
        onPointerCancel={() => { start.current = null }}
      >
        <div key={p.key} className="fhg-fade absolute inset-0 flex items-center justify-center p-3 sm:px-28 sm:py-6 [&_img]:pointer-events-none">
          <Whole src={p.src} alt={p.alt} w={p.w} h={p.h} sizes="100vw" priority className="h-auto max-h-full w-auto max-w-full object-contain" />
        </div>
        {next && photos.length > 1 ? <div aria-hidden className="pointer-events-none absolute h-px w-px overflow-hidden opacity-0"><Whole src={next.src} alt="" w={next.w} h={next.h} sizes="100vw" priority /></div> : null}
        {photos.length > 1 ? (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute inset-y-0 left-0 hidden w-24 items-center justify-center sm:flex"><Arrow back /></button>
            <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute inset-y-0 right-0 hidden w-24 items-center justify-center sm:flex"><Arrow /></button>
          </>
        ) : null}
      </div>
      <div className="flex items-end justify-between gap-6 px-5 pb-5 pt-2 font-body sm:px-8">
        <div aria-live="polite">
          <p className="text-base font-semibold">{p.title}</p>
          <p className="mt-0.5 text-sm text-white/70">{[p.where, p.credit ? `Photo by ${p.credit}` : null].filter(Boolean).join(' · ') || p.brand}</p>
          {p.album ? <FLink href={`/gallery/${p.album}`} onClick={close} className="fhg-line mt-2 inline-block text-sm">View album</FLink> : null}
        </div>
        {photos.length > 1 ? <div className="flex gap-1 sm:hidden"><button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="flex h-12 w-12 items-center justify-center"><Arrow back /></button><button type="button" onClick={() => go(1)} aria-label="Next photo" className="flex h-12 w-12 items-center justify-center"><Arrow /></button></div> : null}
      </div>
    </div>
  )
}
const Arrow = ({ back }: { back?: boolean }) => <svg aria-hidden viewBox="0 0 40 16" className={`w-10 ${back ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M0 8h38M31 1l7 7-7 7" /></svg>
