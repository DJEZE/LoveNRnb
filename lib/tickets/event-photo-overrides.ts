/**
 * Photos that ship with the website for a specific event, added on top of whatever is saved in admin.
 * Matched by event name, so they show up as soon as the event is published, with no database change.
 * Same absolute URLs as the SQL in prisma/migrations/manual_event_photos_beyonce_rihanna.sql, so running
 * that SQL as well never shows a photo twice.
 */
const SITE = 'https://www.lovenrnb.com'

const OVERRIDES: { matches: (name: string) => boolean; images: string[] }[] = [
  {
    matches: (name) => /beyonc/i.test(name) && /rihanna/i.test(name),
    images: [1, 2, 3, 4].map((n) => `${SITE}/images/events/beyonce-vs-rihanna/img-0${n}.jpg`),
  },
]

export function withPhotoOverrides(
  name: string,
  cover: string | null,
  extra: string[],
): { cover: string | null; extra: string[] } {
  const hit = OVERRIDES.find((o) => o.matches(name))
  if (!hit) return { cover, extra }
  const seen = new Set(extra)
  const merged = [...extra, ...hit.images.filter((src) => !seen.has(src))]
  return { cover: cover ?? hit.images[0], extra: merged }
}
