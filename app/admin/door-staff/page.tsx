import { requireAdminPage } from '@/lib/admin/page-guard'
import { DoorStaffManager } from '@/components/admin/DoorStaffManager'

export const dynamic = 'force-dynamic'

export default async function DoorStaffPage({ searchParams }: { searchParams: Promise<{ event?: string | string[] }> }) {
  await requireAdminPage()
  const { event } = await searchParams
  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <h1 className="text-2xl font-bold text-white">Door staff</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Add the email door staff use to sign in to the app. Each person works one event: they only see Door mode (scan and sell) for that event. They never get the web admin.
      </p>
      <DoorStaffManager initialEventId={typeof event === 'string' ? event : ''} />
    </div>
  )
}
