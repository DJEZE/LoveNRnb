import type { Metadata } from 'next'
import { FiftyFooter, FiftyNav } from '@/components/fifty/Chrome'
import { FIFTY } from '@/lib/brands/fifty'

export const metadata: Metadata = {
  title: { default: 'Fifty Hospitality', template: '%s · Fifty Hospitality' },
  description: `${FIFTY.tagline} Get tickets, reserve a section, join the guestlist.`,
  openGraph: { siteName: 'Fifty Hospitality', title: 'Fifty Hospitality', description: FIFTY.tagline },
}

export default function FiftyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-black text-white">
      <FiftyNav />
      <main>{children}</main>
      <FiftyFooter />
    </div>
  )
}
