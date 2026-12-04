'use client'

import { useRef, useState, useEffect } from 'react'

export function ImageCarousel({ images }: { images: string[] }) {
  const [current, setCurrent] = useState(0)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.idx)
            if (!isNaN(idx)) setCurrent(idx)
          }
        })
      },
      { root: el, threshold: 0.5 },
    )
    el.querySelectorAll('[data-idx]').forEach((slide) => observer.observe(slide))
    return () => observer.disconnect()
  }, [images.length])

  if (images.length === 0) return <div className="h-56 bg-zinc-900" />

  return (
    <div className="relative">
      {/* Scroll container */}
      <div
        ref={ref}
        className="flex overflow-x-auto snap-x snap-mandatory scrollbar-none"
        style={{ scrollbarWidth: 'none' }}
      >
        {images.map((url, idx) => (
          <div
            key={url}
            data-idx={idx}
            className="shrink-0 w-full snap-center"
            style={{ height: '62vmax', maxHeight: '72vh', minHeight: '300px' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="w-full h-full object-cover object-top" />
          </div>
        ))}
      </div>

      {/* Gradient overlay */}
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black to-transparent pointer-events-none" />

      {/* Dots */}
      {images.length > 1 && (
        <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5 pointer-events-none">
          {images.map((_, idx) => (
            <div
              key={idx}
              className={`rounded-full transition-all ${
                idx === current
                  ? 'w-4 h-1.5 bg-white'
                  : 'w-1.5 h-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
