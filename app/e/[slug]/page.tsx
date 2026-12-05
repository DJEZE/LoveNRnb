import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { PublicEventPage, eventPageMetadata } from '@/components/event/PublicEventPage'
import { SESSION_COOKIE } from '@/lib/admin/auth'
import { ConfigError } from '@/lib/tickets/config'
import { previewRequested, resolveEventView, type EventView } from '@/lib/tickets/preview'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: { slug: string }
  searchParams: { preview?: string | string[] }
}): Promise<Metadata> {
  try {
    const token = cookies().get(SESSION_COOKIE)?.value ?? ''
    const view = await resolveEventView({
      slug: params.slug,
      preview: previewRequested(searchParams.preview),
      sessionToken: token,
    })
    return eventPageMetadata(view)
  } catch {
    return { title: 'Event', robots: { index: false, follow: false } }
  }
}

export default async function EventPage({
  params,
  searchParams,
}: {
  params: { slug: string }
  searchParams: { canceled?: string; preview?: string | string[] }
}) {
  let view: EventView | null
  try {
    const token = cookies().get(SESSION_COOKIE)?.value ?? ''
    view = await resolveEventView({
      slug: params.slug,
      preview: previewRequested(searchParams.preview),
      sessionToken: token,
    })
  } catch (error) {
    if (error instanceof ConfigError) notFound()
    throw error
  }
  if (!view) notFound()
  return (
    <PublicEventPage
      event={view.event}
      draftPreview={view.draftPreview}
      canceled={searchParams.canceled === '1'}
    />
  )
}
