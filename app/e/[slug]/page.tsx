import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PublicEventPage, eventPageMetadata } from '@/components/event/PublicEventPage'
import { ConfigError } from '@/lib/tickets/config'
import { getPublicEventBySlug, listPublicEvents } from '@/lib/tickets/catalog'
import { getPublicGuestlist, type PublicGuestlist } from '@/lib/tickets/guestlist'

export const revalidate = 60

export async function generateStaticParams() {
  try {
    const events = await listPublicEvents()
    return events.map((e) => ({ slug: e.slug }))
  } catch {
    return []
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  try {
    const { slug } = await params
    const event = await getPublicEventBySlug(slug)
    return eventPageMetadata(event ? { event, draftPreview: false } : null)
  } catch {
    return { title: 'Event', robots: { index: false, follow: false } }
  }
}

export default async function EventPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  let event
  let guestlist: PublicGuestlist | null = null
  try {
    const [loaded, list] = await Promise.all([
      getPublicEventBySlug(slug),
      getPublicGuestlist(slug).catch((error: unknown) => {
        console.error(JSON.stringify({
          level: 'error',
          msg: 'guestlist_unavailable',
          error: error instanceof Error ? error.message : 'guestlist failed',
        }))
        return null
      }),
    ])
    event = loaded
    guestlist = list
  } catch (error) {
    if (error instanceof ConfigError) notFound()
    throw error
  }
  if (!event) notFound()
  return <PublicEventPage event={event} draftPreview={false} guestlist={guestlist} />
}
