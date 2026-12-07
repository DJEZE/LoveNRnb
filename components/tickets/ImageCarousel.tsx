'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'

export function ImageCarousel({
  images,
  variant = 'hero',
  alt = '',
  frame = 'hero',
}: {
  images: string[]
  variant?: 'hero' | 'gallery'
  alt?: string
  frame?: 'hero' | 'poster'
}) {
  const [current, setCurrent] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const gallery = variant === 'gallery'
  const poster = frame === 'poster' && !gallery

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

  function optimized(src: string) {
    if (src.startsWith('/')) return true
    try {
      const url = new URL(src)
      if (url.protocol !== 'https:') return false
      return (
        url.hostname.endsWith('.public.blob.vercel-storage.com') ||
        url.hostname === 'files.stripe.com' ||
        url.hostname.endsWith('.stripe.com') ||
        url.hostname === 'stripe-camo.global.ssl.fastly.net'
      )
    } catch {
      return false
    }
  }

  function scrollToIndex(index: number) {
    const el = ref.current
    if (!el) return
    const next = (index + images.length) % images.length
    el.scrollTo({ left: el.clientWidth * next, behavior: 'smooth' })
  }

  if (images.length === 0) {
    if (gallery) return null
    return <div className="h-56 bg-zinc-900" />
  }

  return (
    <div className="relative">
      <div
        ref={ref}
        className="flex overflow-x-auto snap-x snap-mandatory scrollbar-none"
        style={{ scrollbarWidth: 'none' }}
        aria-roledescription="carousel"
        aria-label={gallery ? 'Event photos' : undefined}
      >
        {images.map((url, idx) => (
          <div
            key={`${idx}-${url}`}
            data-idx={idx}
            className={`relative shrink-0 w-full snap-center ${gallery ? 'h-64 sm:h-80' : ''} ${poster ? 'aspect-[4/5]' : ''}`}
            style={gallery || poster ? undefined : { height: '62vmax', maxHeight: '72vh', minHeight: '300px' }}
          >
            <CarouselImage
              src={url}
              alt={alt ? `${alt} ${idx + 1} of ${images.length}` : ''}
              optimized={optimized(url)}
              priority={idx === 0 && frame === 'hero'}
              sizes={
                gallery
                  ? '(max-width: 640px) 100vw, 50vw'
                  : poster
                    ? '(min-width: 1024px) 340px, 100vw'
                    : '100vw'
              }
              className={`object-cover ${gallery ? 'object-center' : 'object-top'}`}
            />
          </div>
        ))}
      </div>

      {gallery ? null : (
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black to-transparent pointer-events-none" />
      )}

      {gallery ? (
        <p className="absolute bottom-3 right-3 bg-black/75 text-white font-body text-xs tabular-nums px-2 py-1 pointer-events-none">
          {current + 1} / {images.length}
        </p>
      ) : null}

      {gallery && images.length > 1 ? (
        <>
          <button
            type="button"
            onClick={() => scrollToIndex(current - 1)}
            className="absolute left-2 top-1/2 -translate-y-1/2 h-9 w-9 bg-black/70 text-white"
            aria-label="Previous photo"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => scrollToIndex(current + 1)}
            className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 bg-black/70 text-white"
            aria-label="Next photo"
          >
            ›
          </button>
        </>
      ) : null}

      {!gallery && images.length > 1 ? (
        <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5 pointer-events-none">
          {images.map((_, idx) => (
            <div
              key={idx}
              className={`rounded-full transition-all ${
                idx === current ? 'w-4 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function CarouselImage({
  src,
  alt,
  optimized,
  priority,
  sizes,
  className,
}: {
  src: string
  alt: string
  optimized: boolean
  priority: boolean
  sizes: string
  className: string
}) {
  if (optimized) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className={className}
      />
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      sizes={sizes}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      className={`absolute inset-0 h-full w-full ${className}`}
    />
  )
}
