import { redirect } from 'next/navigation'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { DoorStaffManager } from '@/components/admin/DoorStaffManager'
import { getPrisma } from '@/lib/tickets/db'

export const dynamic = 'force-dynamic'

export default async function DoorStaffPage({ searchParams }: { searchParams: Promise<{ event?: string | string[] }> }) {
  await requireAdminPage()
  const { event } = await searchParams
  // "Ticket scanners" in the app links here with its event: go to that event's own Door staff tab.
  if (typeof event === 'string' && await getPrisma().event.findUnique({ where: { id: event }, select: { id: true } })) {
    redirect(`/admin/events/${encodeURIComponent(event)}?tab=staff`)
  }
  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <h1 className="text-2xl font-bold text-white">Door staff</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Add the email door staff use to sign in to the app. Each person works one event: in the app they only see Door mode, where they can scan tickets for that event. They never see sales, orders, money or the Admin portal.
      </p>
      <DoorStaffManager />
    </div>
  )
}
