'use client'

import { getImageProps } from 'next/image'
import { useEffect, useState } from 'react'
import { FLink } from './base'
import { Cover } from './Pic'
import { btnLine, btnSolid } from './ui'

type Props = { line1: string; line2: string; copy: string; mode: 'auto' | 'video' | 'slideshow'; videoUrl: string | null; posterUrl: string | null; slides: string[] }

/**
 * Full screen opening. The first picture is in the page itself, so it paints at once; the slideshow or video starts
 * after that. "auto" plays the vertical film on phones and event photography on wider screens.
 */
export function FhgHero({ line1, line2, copy, mode, videoUrl, posterUrl, slides }: Props) {
  const [play, setPlay] = useState<'still' | 'video' | 'slides'>('still')
  const [paused, setPaused] = useState(false)
  const [at, setAt] = useState(0)
  const [ready, setReady] = useState(false)
  const phonePoster = mode !== 'slideshow' && videoUrl && posterUrl ? posterUrl : slides[0]
  const widePoster = mode === 'video' && videoUrl && posterUrl ? posterUrl : slides[0]

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    const phone = window.matchMedia('(max-width: 767px)')
    const pick = () => setPlay(videoUrl && (mode === 'video' || (mode === 'auto' && phone.matches)) ? 'video' : slides.length > 1 ? 'slides' : 'still')
    // Let the page finish loading first.
    const t = window.setTimeout(pick, 1200)
    phone.addEventListener('change', pick)
    return () => { window.clearTimeout(t); phone.removeEventListener('change', pick) }
  }, [mode, videoUrl, slides.length])
  useEffect(() => {
    if (play !== 'slides' || paused) return
    const t = window.setInterval(() => { if (!document.hidden) setAt((n) => (n + 1) % slides.length) }, 6000)
    return () => window.clearInterval(t)
  }, [play, paused, slides.length])

  const props = (src: string) => src.startsWith('/') || src.includes('.public.blob.vercel-storage.com/') ? getImageProps({ src, alt: '', width: 2000, height: 1333, sizes: '100vw', quality: 75 }).props : { src, srcSet: src }
  const wide = props(widePoster), phone = props(phonePoster)

  return (
    <section aria-label="Welcome" className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-black">
      <div className="absolute inset-0 -z-10">
        <picture>
          <source media="(min-width: 768px)" srcSet={wide.srcSet} sizes="100vw" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={phone.src} srcSet={phone.srcSet} sizes="100vw" alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
        </picture>
        {play === 'slides' ? slides.map((s, i) => (
          // Only the current picture and the next one are loaded.
          i === at || i === (at + 1) % slides.length || i === (at + slides.length - 1) % slides.length ? <div key={s} className="fhg-slide" data-on={i === at}><Cover src={s} alt="" sizes="100vw" /></div> : null
        )) : null}
        {play === 'video' ? (
          <video
            key={videoUrl} src={videoUrl!} poster={(mode === 'video' ? posterUrl : phonePoster) ?? undefined} autoPlay muted loop playsInline aria-hidden tabIndex={-1} onPlaying={() => setReady(true)}
            ref={(v) => { if (v) { v.muted = true; if (paused) v.pause(); else void v.play().catch(() => null) } }}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`}
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090909] via-black/35 to-black/50" />
      </div>

      <div className="fhg-pad pb-10 pt-40 sm:pb-14">
        <div className="fhg-wrap">
          <h1 className="fhg-d fhg-xl"><span className="block">{line1}</span> <span className="block">{line2}</span></h1>
          <div className="mt-8 flex flex-wrap items-end justify-between gap-8">
            <div>
              <p className="max-w-xl font-body text-lg leading-relaxed text-white/90 sm:text-xl">{copy}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <FLink href="/brands" className={btnSolid}>Explore Our Brands</FLink>
                <FLink href="/calendar" className={btnLine}>Upcoming Events</FLink>
              </div>
            </div>
            <div className="flex items-center gap-6">
              {play !== 'still' ? <button type="button" onClick={() => setPaused((p) => !p)} className="min-h-11 font-body text-sm text-white/80 hover:text-white">{paused ? 'Play background' : 'Pause background'}</button> : null}
              <a href="#brands" aria-label="Scroll down" className="hidden h-14 w-11 justify-center sm:flex"><span aria-hidden className="fhg-cue block h-full w-px bg-white" /></a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
