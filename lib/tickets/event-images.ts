import { isPoshVipUrl } from './posh'

function usableHeroImage(url: string): boolean {
  return url.length > 0 && !isPoshVipUrl(url)
}

/** Cover first, then gallery photos in the order they were saved. A gallery URL that matches the cover is omitted. Old ticket-site URLs are omitted. */
export function eventHeroImages(
  cover: string | null | undefined,
  gallery: readonly unknown[] | null | undefined,
): string[] {
  const coverUrl = typeof cover === 'string' && usableHeroImage(cover) ? cover : null
  const rest: string[] = []
  for (const item of gallery ?? []) {
    if (typeof item !== 'string' || !usableHeroImage(item)) continue
    if (coverUrl !== null && item === coverUrl) continue
    rest.push(item)
  }
  return coverUrl === null ? rest : [coverUrl, ...rest]
}

/** Our own site's photos saved with a full address become a plain path, so the website can resize them. */
export function webImageSrc(src: string): string {
  return src.replace(/^https:\/\/(www\.)?lovenrnb\.com(?=\/images\/)/, '')
}

/** True when next/image may resize this photo. Any other host has to load as it is. */
export function canOptimizeImage(src: string): boolean {
  if (src.startsWith('/')) return true
  try {
    const url = new URL(src)
    return url.protocol === 'https:' && (
      url.hostname.endsWith('.public.blob.vercel-storage.com') ||
      url.hostname === 'files.stripe.com' ||
      url.hostname.endsWith('.stripe.com') ||
      url.hostname === 'stripe-camo.global.ssl.fastly.net'
    )
  } catch {
    return false
  }
}
