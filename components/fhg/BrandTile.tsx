'use client'

import { useRef, useState } from 'react'
import type { SiteBrand } from '@/lib/fhg/settings'
import type { Video } from '@/lib/fhg/view'
import { FLink } from './base'
import { BrandLogo, Cover } from './Pic'
import { VideoStill } from './Theater'

/** One brand: photo, logo, a line about it. Desktop pointers get a muted preview when the brand has one. */
export function BrandTile({ brand, still, feature, priority }: { brand: SiteBrand; still?: Video | null; feature?: boolean; priority?: boolean }) {
  const [show, setShow] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const preview = brand.video
  const enter = () => { if (preview && window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) { setShow(true); void video.current?.play().catch(() => null) } }
  const leave = () => { setShow(false); video.current?.pause() }
  // The only portrait we have of DJEZE is a bright studio shot; black and white keeps the page dark.
  const tone = brand.slug === 'djeze-and-friends' && brand.cover === '/images/artists/djeze.jpg' ? 'brightness-[0.62] contrast-125 grayscale' : ''
  return (
    <FLink href={`/brands/${brand.slug}`} onMouseEnter={enter} onMouseLeave={leave} className={`fhg-zoom group relative isolate flex flex-col justify-end overflow-hidden bg-[#121214] ${feature ? 'min-h-[34rem] lg:aspect-[21/10] lg:min-h-0' : 'min-h-[30rem] lg:aspect-[5/6] xl:aspect-square'}`}>
      <span className="absolute inset-0 -z-10">
        {brand.cover ? <Cover src={brand.cover} alt={brand.coverAlt} sizes={feature ? '100vw' : '(min-width: 1024px) 50vw, 100vw'} priority={priority} position={brand.coverPosition} className={tone} /> : still ? <VideoStill v={still} /> : null}
        {preview ? <video ref={video} src={show ? preview : undefined} muted loop playsInline aria-hidden tabIndex={-1} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${show ? 'opacity-100' : 'opacity-0'}`} /> : null}
        <span className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-transparent" />
      </span>
      <span className="block p-6 sm:p-9 lg:p-12">
        <BrandLogo logo={brand.logo} name={brand.name} className={feature ? 'w-44 sm:w-56 lg:w-72' : brand.slug === 'djeze-and-friends' || brand.slug === 'lovenrnb' ? 'w-36 sm:w-44' : 'w-52 sm:w-64'} />
        <span className="mt-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <span className="block max-w-lg font-body text-base leading-relaxed text-white/85 sm:text-lg">{brand.description}</span>
          <span className="fhg-line font-body text-base font-semibold">Explore Brand</span>
        </span>
      </span>
    </FLink>
  )
}
