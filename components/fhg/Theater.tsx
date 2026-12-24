'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Video } from '@/lib/fhg/view'
import { FLink, track, useBase, useLayer } from './base'

const Ctx = createContext<(v: Video, list: Video[]) => void>(() => {})

/** YouTube picture, then a smaller one if the large size does not exist. */
export function Thumb({ v, big, className = '' }: { v: Video; big?: boolean; className?: string }) {
  const sizes = v.thumb ? [v.thumb] : v.youtubeId ? [...(big ? [`https://i.ytimg.com/vi/${v.youtubeId}/maxresdefault.jpg`] : []), `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`] : []
  const [n, setN] = useState(0)
  const ref = useRef<HTMLImageElement>(null)
  // YouTube answers a missing size with a tiny grey picture instead of an error.
  const check = () => { const i = ref.current; if (i?.complete && i.naturalWidth > 0 && i.naturalWidth <= 120 && n < sizes.length - 1) setN(n + 1) }
  useEffect(check) // eslint-disable-line react-hooks/exhaustive-deps
  if (!sizes[n]) return null
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={sizes[n]} alt="" loading={big ? 'eager' : 'lazy'} decoding="async" onLoad={check} onError={() => setN((x) => x + 1)} className={`absolute inset-0 h-full w-full object-cover ${className}`} />
}

export function TheaterProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<{ v: Video; list: Video[] } | null>(null)
  const open = useCallback((v: Video, list: Video[]) => setNow({ v, list }), [])
  return <Ctx.Provider value={open}>{children}{now ? <Theater {...now} open={open} close={() => setNow(null)} /> : null}</Ctx.Provider>
}

/** The player. YouTube is only contacted for a video once someone presses play. */
export function Player({ v, autoplay }: { v: Video; autoplay?: boolean }) {
  const [on, setOn] = useState(!!autoplay)
  useEffect(() => { if (on) track('video_play', v.slug.slice(0, 110), { brand: v.brand, content_name: v.title }) }, [on, v.slug, v.brand, v.title])
  if (on && v.youtubeId) return <iframe key={v.key} src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1&rel=0&playsinline=1`} title={v.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="absolute inset-0 h-full w-full border-0" />
  if (on && v.file) return <video key={v.key} src={v.file} poster={v.thumb ?? undefined} controls autoPlay playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />
  return (
    <button type="button" onClick={() => setOn(true)} aria-label={`Play ${v.title}`} className="fhg-zoom group absolute inset-0 overflow-hidden">
      <Thumb v={v} big className={v.isShort ? '!object-contain' : ''} /><PlayMark big />
    </button>
  )
}

function Theater({ v, list, open, close: shut }: { v: Video; list: Video[]; open: (v: Video, list: Video[]) => void; close: () => void }) {
  const box = useRef<HTMLDivElement>(null), top = useRef<HTMLDivElement>(null), closeRef = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => shut(), []) // eslint-disable-line react-hooks/exhaustive-deps
  useLayer(true, close)
  useEffect(() => { closeRef.current?.focus() }, [])
  useEffect(() => { top.current?.scrollTo({ top: 0 }) }, [v.key])
  const others = list.filter((x) => x.key !== v.key).slice(0, 12)
  return (
    <div ref={top} data-fhg-layer role="dialog" aria-modal="true" aria-label={v.title} className="fhg-fade fixed inset-0 z-[80] overflow-y-auto bg-black">
      <div className="mx-auto max-w-[1500px] px-4 pb-16 sm:px-8">
        <div className="flex items-center justify-end gap-6 font-body text-sm">
          <button type="button" onClick={() => void box.current?.requestFullscreen?.().catch(() => null)} className="hidden min-h-12 text-white/80 hover:text-white sm:block">Full screen</button>
          <button ref={closeRef} type="button" onClick={close} className="min-h-12 font-semibold">Close</button>
        </div>
        <div ref={box} className={`relative mx-auto w-full bg-black ${v.isShort ? 'aspect-[9/16] max-h-[78svh] max-w-[calc(78svh*9/16)]' : 'aspect-video max-h-[78svh]'}`}><Player key={v.key} v={v} autoplay /></div>
        <div className="mt-7 flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-3xl">
            <h2 className="fhg-d fhg-md !normal-case">{v.title}</h2>
            <p className="mt-3 font-body text-base text-white/70">{[v.brand, v.label, v.date].filter(Boolean).join(' · ')}</p>
            {v.description ? <p className="mt-4 line-clamp-4 whitespace-pre-line font-body text-base leading-relaxed text-white/75">{v.description}</p> : null}
          </div>
          <VideoActions v={v} page onNavigate={close} />
        </div>
        {others.length ? <div className="mt-14"><h3 className="mb-5 font-body text-lg font-semibold">More to watch</h3><div className="fhg-rail">{others.map((o) => <VideoCard key={o.key} v={o} list={list} onOpen={() => open(o, list)} />)}</div></div> : null}
      </div>
    </div>
  )
}

export function VideoActions({ v, page, onNavigate }: { v: Video; page?: boolean; onNavigate?: () => void }) {
  const base = useBase()
  const [copied, setCopied] = useState(false)
  async function share() {
    const url = `${window.location.origin}${base}/videos/${v.slug}`
    try { if (navigator.share) await navigator.share({ title: v.title, url }); else { await navigator.clipboard.writeText(url); setCopied(true) } } catch { /* closed the share sheet */ }
  }
  return (
    <div className="flex flex-wrap gap-6 font-body text-sm font-semibold">
      <button type="button" onClick={share} className="fhg-line">{copied ? 'Link copied' : 'Share'}</button>
      {v.youtubeId ? <a href={v.isShort ? `https://www.youtube.com/shorts/${v.youtubeId}` : `https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener noreferrer" className="fhg-line">Watch on YouTube</a> : null}
      {page ? <FLink href={`/videos/${v.slug}`} onClick={onNavigate} className="fhg-line">Video page</FLink> : null}
    </div>
  )
}

function PlayMark({ big }: { big?: boolean }) {
  return <span aria-hidden className={`absolute bottom-4 left-4 flex items-center justify-center bg-white text-black transition-colors group-hover:bg-[#F3062D] group-hover:text-white ${big ? 'h-16 w-16 sm:bottom-8 sm:left-8 sm:h-20 sm:w-20' : 'h-11 w-11'}`}><svg viewBox="0 0 12 14" className={big ? 'w-6' : 'w-3.5'} fill="currentColor"><path d="M0 0l12 7-12 7z" /></svg></span>
}

export function VideoCard({ v, list, onOpen, wide }: { v: Video; list: Video[]; onOpen?: () => void; wide?: boolean }) {
  const open = useContext(Ctx)
  return (
    <article className={wide ? 'w-full' : v.isShort ? 'w-[25vw] sm:w-[127px] lg:w-[143px]' : 'w-[79vw] sm:w-[400px] lg:w-[452px]'}>
      <FLink href={`/videos/${v.slug}`} prefetch={false} className="group block" onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); (onOpen ?? (() => open(v, list)))() }}>
        <span className={`fhg-zoom relative block overflow-hidden bg-[#121214] ${v.isShort ? 'aspect-[9/16]' : 'aspect-video'}`}><Thumb v={v} /><PlayMark /></span>
        <span className={`mt-4 font-body font-semibold leading-snug [overflow-wrap:anywhere] ${v.isShort && !wide ? 'line-clamp-3 text-sm' : 'line-clamp-2 text-base'}`}>{v.title}</span>
        <span className="mt-1 block font-body text-sm text-white/65">{[v.brand, v.label].filter(Boolean).join(' · ')}</span>
      </FLink>
    </article>
  )
}

export function VideoRail({ videos }: { videos: Video[] }) {
  return <div className="fhg-rail" tabIndex={0} role="region" aria-label="Videos, scroll sideways for more">{videos.map((v) => <VideoCard key={v.key} v={v} list={videos} />)}</div>
}

/** One large video. Opens the theater. */
export function VideoFeature({ v, list, as: Tag = 'h3' }: { v: Video; list: Video[]; as?: 'h2' | 'h3' }) {
  const open = useContext(Ctx)
  return (
    <FLink href={`/videos/${v.slug}`} prefetch={false} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(v, list) }} className="group block">
      <span className="fhg-zoom relative block aspect-video overflow-hidden bg-[#121214] lg:aspect-[21/10]"><Thumb v={v} big className={v.isShort ? '!object-contain' : ''} /><PlayMark big /></span>
      <span className="mt-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <Tag className="fhg-d fhg-md max-w-4xl !normal-case">{v.title}</Tag>
        <span className="font-body text-base text-white/70">{[v.brand, v.label, v.date].filter(Boolean).join(' · ')}</span>
      </span>
    </FLink>
  )
}
/** A YouTube still used as a background picture. */
export function VideoStill({ v, className }: { v: Video; className?: string }) { return <Thumb v={v} big className={className} /> }
