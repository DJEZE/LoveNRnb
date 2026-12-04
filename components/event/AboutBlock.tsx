'use client'

import React, { useEffect, useRef, useState } from 'react'
import { eventAboutText } from '@/lib/tickets/event-display'

export function AboutBlock({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [canToggle, setCanToggle] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let cancelled = false
    const mobileQuery = window.matchMedia('(max-width: 767px)')

    const measure = () => {
      if (cancelled) return
      const node = ref.current
      if (!node || open || !mobileQuery.matches) {
        setCanToggle(false)
        return
      }
      const overflows = node.scrollHeight > node.clientHeight + 1
      setCanToggle((current) => (current === overflows ? current : overflows))
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    mobileQuery.addEventListener('change', measure)
    const fontsReady = document.fonts?.ready
    void fontsReady?.then(() => {
      if (!cancelled) measure()
    })

    return () => {
      cancelled = true
      observer.disconnect()
      mobileQuery.removeEventListener('change', measure)
    }
  }, [text, open])

  if (!text.trim()) return null

  return (
    <>
      <p
        ref={ref}
        className={`whitespace-pre-line break-words font-body text-sm leading-relaxed text-white/75 ${open ? '' : 'line-clamp-6 md:line-clamp-none'}`}
      >
        {text}
      </p>
      {canToggle || open ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="mt-3 font-body text-sm text-white underline underline-offset-4 md:hidden"
        >
          {open ? 'Show less' : 'Read more'}
        </button>
      ) : null}
    </>
  )
}

export function EventAbout({
  title,
  meta,
  longDescription,
}: {
  title: string
  meta: string
  longDescription: string | null | undefined
}) {
  const about = eventAboutText(longDescription)
  if (!about) return null
  return (
    <section data-testid="about-this-event" className="mt-8 border-t border-white/10 pt-8">
      <h2 className="font-body text-2xl font-bold leading-tight text-white">{title}</h2>
      <p className="mt-2 font-body text-sm text-white/60">{meta}</p>
      <div className="mt-4">
        <AboutBlock text={about} />
      </div>
    </section>
  )
}
