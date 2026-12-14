import Link from 'next/link'
import { requireAdminPage } from '@/lib/admin/page-guard'
import { BRAND_KEYS, defaultBrandDoc } from '@/lib/brand-doc'

export const dynamic = 'force-dynamic'

export default async function AdminBrandsPage() {
  await requireAdminPage()
  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-bold text-white">Brand pages</h1>
      <p className="mt-1 text-sm text-zinc-400">Edit the text and photos on the LoveNRnB Live, Fest, OffTheWall and Close Quarterz pages. Changes show on the website and in the iOS app.</p>
      <ul className="mt-6 space-y-2">
        {BRAND_KEYS.map((key) => (
          <li key={key}>
            <Link href={`/admin/brands/${key}`} className="flex items-center justify-between rounded-xl bg-zinc-900 px-4 py-4 text-white hover:bg-zinc-800">
              <span className="font-semibold">{defaultBrandDoc(key).name}</span>
              <span className="text-sm text-zinc-500">Edit →</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
