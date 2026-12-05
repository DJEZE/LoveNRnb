/** Absolute public event URL. Uses NEXT_PUBLIC_SITE_URL when it is set. */
export function publicEventUrl(slug: string, origin: string): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  const base = configured || origin
  try {
    return new URL(`/e/${slug}`, base).href
  } catch {
    return new URL(`/e/${slug}`, origin).href
  }
}
