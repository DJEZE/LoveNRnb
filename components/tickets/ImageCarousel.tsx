'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import Image from 'next/image'
import { canOptimizeImage, webImageSrc } from '@/lib/tickets/event-images'

type Size = { width: number; height: number }

/** Until the photo has loaded we don't know its shape. Most flyers are portrait. */
const UNKNOWN_SIZE: Size = { width: 4, height: 5 }

/**
 * As tall as the photo at full width, but short enough that the event name still clears the site header
 * and the Buy tickets bar. The hero always spans the full screen width.
 */
function heroHeight({ width, height }: Size) {
  return `min(${((height / width) * 100).toFixed(3)}vw, 85svh, 100svh - 17rem)`
}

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
  const hero = !gallery && !poster
  const [sizes, setSizes] = useState<Record<string, Size>>({})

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

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (images.length < 2 || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return
    event.preventDefault()
    scrollToIndex(current + (event.key === 'ArrowRight' ? 1 : -1))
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
        className={`flex overflow-x-auto snap-x snap-mandatory scrollbar-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white${hero ? ' transition-[height] duration-300 motion-reduce:transition-none' : ''}`}
        style={hero ? { scrollbarWidth: 'none', height: heroHeight(sizes[images[current]] ?? UNKNOWN_SIZE), minHeight: '240px' } : { scrollbarWidth: 'none' }}
        aria-roledescription="carousel"
        role="group"
        aria-label={gallery || !alt ? 'Event photos' : `${alt} photos`}
        tabIndex={images.length > 1 ? 0 : undefined}
        onKeyDown={onKeyDown}
      >
        {images.map((url, idx) => (
          <div
            key={`${idx}-${url}`}
            data-idx={idx}
            className={`relative shrink-0 w-full snap-center ${gallery ? 'h-64 sm:h-80' : ''} ${poster ? 'aspect-[4/5]' : ''} ${hero ? 'h-full overflow-hidden' : ''}`}
          >
            {/* A blurred copy fills whatever space the whole photo leaves. Tiny file: it is only ever seen blurred. */}
            {hero ? (
              <div aria-hidden="true" className="absolute inset-0">
                <CarouselImage
                  src={webImageSrc(url)}
                  alt=""
                  optimized={canOptimizeImage(webImageSrc(url))}
                  priority={false}
                  sizes="64px"
                  className="scale-125 object-cover blur-2xl brightness-50"
                />
              </div>
            ) : null}
            <CarouselImage
              src={webImageSrc(url)}
              alt={alt ? `${alt} ${idx + 1} of ${images.length}` : ''}
              optimized={canOptimizeImage(webImageSrc(url))}
              priority={idx === 0 && frame === 'hero'}
              sizes={
                gallery
                  ? '(max-width: 640px) 100vw, 50vw'
                  : poster
                    ? '(min-width: 1024px) 340px, 100vw'
                    : '100vw'
              }
              className={hero ? 'object-contain' : `object-cover ${gallery ? 'object-center' : 'object-top'}`}
              onSize={hero ? (size) => setSizes((known) => ({ ...known, [url]: size })) : undefined}
            />
          </div>
        ))}
      </div>

      {gallery ? null : (
        <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t to-transparent pointer-events-none ${hero ? 'h-16 from-black/60' : 'h-32 from-black'}`} />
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
  onSize,
}: {
  src: string
  alt: string
  optimized: boolean
  priority: boolean
  sizes: string
  className: string
  onSize?: (size: Size) => void
}) {
  const report = (img: HTMLImageElement) => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) onSize?.({ width: img.naturalWidth, height: img.naturalHeight })
  }
  const plain = useRef<HTMLImageElement>(null)
  // A plain image can finish loading before React is listening, so check once on mount. next/image does this itself.
  useEffect(() => {
    if (plain.current?.complete) report(plain.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (optimized) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className={className}
        onLoad={onSize ? (event) => report(event.currentTarget) : undefined}
      />
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={plain}
      src={src}
      alt={alt}
      sizes={sizes}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      className={`absolute inset-0 h-full w-full ${className}`}
      onLoad={onSize ? (event) => report(event.currentTarget) : undefined}
    />
  )
}
