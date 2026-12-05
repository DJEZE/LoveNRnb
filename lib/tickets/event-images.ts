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
