import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PublicEventPage, eventPageMetadata } from '@/components/event/PublicEventPage'
import { ConfigError } from '@/lib/tickets/config'
import { getPublicEventBySlug, listPublicEvents } from '@/lib/tickets/catalog'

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
  try {
    event = await getPublicEventBySlug(slug)
  } catch (error) {
    if (error instanceof ConfigError) notFound()
    throw error
  }
  if (!event) notFound()
  return <PublicEventPage event={event} draftPreview={false} />
}
