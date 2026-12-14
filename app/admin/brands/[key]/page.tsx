import { notFound } from 'next/navigation'
import { BrandEditor } from '@/components/admin/BrandEditor'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { BRAND_KEYS, loadBrandDoc } from '@/lib/brand-doc'
import type { BrandKey } from '@/lib/mobile-events'

export const dynamic = 'force-dynamic'

export default async function AdminBrandPage({ params }: { params: Promise<{ key: string }> }) {
  await requireAdminPage()
  const { key } = await params
  if (!BRAND_KEYS.includes(key as BrandKey)) notFound()
  const doc = await loadBrandDoc(key as BrandKey)
  return <BrandEditor brandKey={key} initial={doc} />
}
