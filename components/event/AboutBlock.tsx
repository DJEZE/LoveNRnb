'use client'

import { useEffect, useRef, useState } from 'react'

export function AboutBlock({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [canToggle, setCanToggle] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || open) return
    setCanToggle(el.scrollHeight > el.clientHeight + 1)
  }, [text, open])

  if (!text.trim()) return null

  return (
    <section>
      <h2 className="mb-3 font-body text-xs uppercase tracking-[0.22em] text-white/50">About this event</h2>
      <p
        ref={ref}
        className={`whitespace-pre-line font-body text-sm leading-relaxed text-white/75 ${open ? '' : 'line-clamp-6'}`}
      >
        {text}
      </p>
      {canToggle || open ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="mt-3 font-body text-sm text-white underline underline-offset-4"
        >
          {open ? 'View less' : 'View more'}
        </button>
      ) : null}
    </section>
  )
}
