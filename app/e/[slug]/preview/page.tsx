import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { PublicEventPage } from '@/components/event/PublicEventPage'
import { SESSION_COOKIE } from '@/lib/admin/auth'
import { ConfigError } from '@/lib/tickets/config'
import { previewRequested, resolveEventView } from '@/lib/tickets/preview'

export const dynamic = 'force-dynamic'

export default async function EventPreviewPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const [{ slug }, cookieStore] = await Promise.all([params, cookies()])
  const token = cookieStore.get(SESSION_COOKIE)?.value ?? ''
  let view
  try {
    view = await resolveEventView({ slug, preview: previewRequested('1'), sessionToken: token })
  } catch (error) {
    if (error instanceof ConfigError) notFound()
    throw error
  }
  if (!view) notFound()
  return <PublicEventPage event={view.event} draftPreview={view.draftPreview} />
}
