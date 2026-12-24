import { FiftyFridaysPortal } from '@/components/fiftyfridays/Portal'
import { requireAdminPage } from '@/lib/admin/page-guard'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export default async function Page({ params, searchParams }: { params: Promise<{ tab?: string[] }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAdminPage()
  const [{ tab }, q] = await Promise.all([params, searchParams])
  return <FiftyFridaysPortal viewer={{ role: 'owner', email: admin.email, name: admin.email, promoterId: null }} base="/admin/fiftyfridays" tab={tab?.[0]} q={q} />
}
