/** Cover first, then gallery photos in the order they were saved. A gallery URL that matches the cover is omitted. */
export function eventHeroImages(
  cover: string | null | undefined,
  gallery: readonly unknown[] | null | undefined,
): string[] {
  const coverUrl = typeof cover === 'string' && cover.length > 0 ? cover : null
  const rest: string[] = []
  for (const item of gallery ?? []) {
    if (typeof item !== 'string' || item.length === 0) continue
    if (coverUrl !== null && item === coverUrl) continue
    rest.push(item)
  }
  return coverUrl === null ? rest : [coverUrl, ...rest]
}
