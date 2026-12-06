import { notFound } from 'next/navigation'
import { DoorOrdersScreen } from '@/components/admin/DoorOrdersScreen'
import { getPrisma } from '@/lib/tickets/db'

export const dynamic = 'force-dynamic'

export default async function EventDoorOrdersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const event = await getPrisma().event.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      venue: { select: { name: true, timezone: true } },
    },
  })
  if (!event) notFound()

  return (
    <DoorOrdersScreen
      eventId={event.id}
      eventName={event.name}
      venueName={event.venue.name}
      timeZone={event.venue.timezone}
    />
  )
}
