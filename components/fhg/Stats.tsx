'use client'

import { useEffect, useRef, useState } from 'react'

/** Company numbers. Written in full in the page, then counted up once when they scroll into view. */
export function FhgStats({ stats }: { stats: { value: string; label: string }[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-14 sm:grid-cols-2 xl:flex xl:justify-between">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col-reverse justify-end gap-3">
          <dt className="max-w-[18ch] font-body text-lg leading-snug text-white/75">{s.label}</dt>
          <dd className="fhg-d fhg-silver text-[clamp(3rem,6vw,6.25rem)] tabular-nums"><Count value={s.value} /></dd>
        </div>
      ))}
    </dl>
  )
}

function Count({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(value)
  useEffect(() => {
    setShown(value)
    const m = /^(\D*)([\d,]+)(.*)$/.exec(value)
    const target = m ? Number(m[2].replace(/,/g, '')) : 0
    if (!m || target < 2 || !ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const start = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 1400)
        const n = Math.round(target * (1 - (1 - t) ** 4))
        setShown(t === 1 ? value : `${m[1]}${m[2].includes(',') ? n.toLocaleString('en-US') : n}${m[3]}`)
        if (t < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }, { threshold: 0.4 })
    io.observe(ref.current)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [value])
  return <><span className="sr-only">{value}</span><span ref={ref} aria-hidden>{shown}</span></>
}
