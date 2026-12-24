import Image from 'next/image'
import type { Logo } from '@/lib/fhg/brands'
import { PHOTO_SIZES } from '@/lib/fhg/photo-sizes'

const optimizable = (src: string) => src.startsWith('/') || /^https:\/\/[^/]+\.public\.blob\.vercel-storage\.com\//.test(src)

/** Fills its box. Resized for the screen when the file is ours; other addresses are shown as they are. */
export function Cover({ src, alt, sizes, priority, position, className = '' }: { src: string; alt: string; sizes: string; priority?: boolean; position?: string; className?: string }) {
  const style = position ? { objectPosition: position } : undefined
  if (optimizable(src)) return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} style={style} className={`object-cover ${className}`} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} style={style} className={`absolute inset-0 h-full w-full object-cover ${className}`} />
}

/** Whole photo at its own shape, never cropped. */
export function Whole({ src, alt, w, h, sizes, priority, className = '' }: { src: string; alt: string; w?: number | null; h?: number | null; sizes: string; priority?: boolean; className?: string }) {
  const [width, height] = w && h ? [w, h] : PHOTO_SIZES[src] ?? [1200, 1500]
  if (optimizable(src)) return <Image src={src} alt={alt} width={width} height={height} sizes={sizes} priority={priority} className={className} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} className={className} />
}

/** Shows a logo without the empty margins in its file. The file itself is untouched. `height` sets its size. */
export function BrandLogo({ logo, name, className = '', sizes = '320px', priority }: { logo: Logo; name: string; className?: string; sizes?: string; priority?: boolean }) {
  if (!logo.box) return <span className={`relative block ${className}`} style={{ aspectRatio: `${logo.w} / ${logo.h}` }}><Pic logo={logo} name={name} sizes={sizes} priority={priority} style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: '0 50%' }} /></span>
  const [x0, y0, x1, y1] = logo.box
  const w = x1 - x0, h = y1 - y0
  return (
    <span className={`relative block overflow-hidden ${className}`} style={{ aspectRatio: `${w} / ${h}` }}>
      <Pic logo={logo} name={name} sizes={sizes} priority={priority} style={{ position: 'absolute', maxWidth: 'none', width: `${(logo.w / w) * 100}%`, height: `${(logo.h / h) * 100}%`, left: `${(-x0 / w) * 100}%`, top: `${(-y0 / h) * 100}%` }} />
    </span>
  )
}
function Pic({ logo, name, sizes, priority, style }: { logo: Logo; name: string; sizes: string; priority?: boolean; style: React.CSSProperties }) {
  if (optimizable(logo.src)) return <Image src={logo.src} alt={name} width={logo.w} height={logo.h} sizes={sizes} priority={priority} style={style} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logo.src} alt={name} style={style} />
}
