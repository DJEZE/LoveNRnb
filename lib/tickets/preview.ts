import { verifySession } from '@/lib/admin/auth'
import { getPreviewEventBySlug, getPublicEventBySlug, type PublicEvent } from './catalog'

export type EventView = {
  event: PublicEvent
  draftPreview: boolean
}

export function previewRequested(value: string | string[] | undefined): boolean {
  return Array.isArray(value) ? value.includes('1') : value === '1'
}

/**
 * Published events stay public. A draft is returned only for `?preview=1`
 * with a valid admin session. Anything else is a 404, same as today.
 */
export async function resolveEventView(input: {
  slug: string
  preview: boolean
  sessionToken: string
}): Promise<EventView | null> {
  const published = await getPublicEventBySlug(input.slug)
  if (published) return { event: published, draftPreview: false }
  if (!input.preview || !input.sessionToken) return null
  const admin = await verifySession(input.sessionToken)
  if (!admin) return null
  const event = await getPreviewEventBySlug(input.slug)
  if (!event) return null
  return { event, draftPreview: true }
}
