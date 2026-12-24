'use client'

import { useEffect, useRef, useState } from 'react'

/** The promo clip. Loads and plays silently only while it is on screen; the button turns the sound on. */
export function PromoVideo() {
  const ref = useRef<HTMLVideoElement>(null)
  const [muted, setMuted] = useState(true)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const v = ref.current
    if (!v || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => undefined); else v.pause() }, { threshold: 0.25 })
    seen.observe(v)
    return () => seen.disconnect()
  }, [])
  const button = 'min-h-11 bg-black/70 px-4 font-body text-sm font-semibold text-white hover:bg-black'
  return (
    <div className="relative mx-auto w-full max-w-sm md:mx-0">
      <video
        ref={ref} src="/images/brands/fifty-fridays-promo-hd.mp4" poster="/images/brands/fifty-fridays-promo-hd.jpg" width={1080} height={1920} muted={muted} loop playsInline preload="none"
        aria-label="FIFTY FRIDAYS at Supreme: the crowd, sparklers and bottle service" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} className="aspect-[9/16] h-auto w-full bg-zinc-950 object-cover"
      />
      <div className="absolute bottom-3 left-3 right-3 flex justify-between gap-2">
        <button type="button" className={button} onClick={() => { const v = ref.current; if (v) { if (v.paused) v.play().catch(() => undefined); else v.pause() } }}>{playing ? 'Pause' : 'Play'}</button>
        <button type="button" className={button} onClick={() => { setMuted(!muted); if (muted) ref.current?.play().catch(() => undefined) }}>{muted ? 'Sound on' : 'Sound off'}</button>
      </div>
    </div>
  )
}
