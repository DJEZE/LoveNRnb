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
  params: Promise<{ slug: string }>
  searchParams: Promise<{ preview?: string | string[] }>
}): Promise<Metadata> {
  try {
    const [{ slug }, { preview }, cookieStore] = await Promise.all([params, searchParams, cookies()])
    const token = cookieStore.get(SESSION_COOKIE)?.value ?? ''
    const view = await resolveEventView({
      slug,
      preview: previewRequested(preview),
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
  params: Promise<{ slug: string }>
  searchParams: Promise<{ canceled?: string; preview?: string | string[] }>
}) {
  const [{ slug }, { canceled, preview }, cookieStore] = await Promise.all([params, searchParams, cookies()])
  let view: EventView | null
  try {
    const token = cookieStore.get(SESSION_COOKIE)?.value ?? ''
    view = await resolveEventView({
      slug,
      preview: previewRequested(preview),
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
      canceled={canceled === '1'}
    />
  )
}
