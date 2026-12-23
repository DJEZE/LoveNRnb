import type { Metadata } from 'next'
import { FiftyFooter, FiftyNav } from '@/components/fifty/Chrome'
import { FIFTY } from '@/lib/brands/fifty'

export const metadata: Metadata = {
  title: { default: 'Fifty Hospitality', template: '%s · Fifty Hospitality' },
  description: `${FIFTY.tagline} Get tickets, reserve a section, join the guestlist.`,
  icons: { icon: '/images/brands/5ifty-icon.png', apple: '/images/brands/5ifty-icon.png' },
  openGraph: { siteName: 'Fifty Hospitality', title: 'Fifty Hospitality', description: FIFTY.tagline, images: [{ url: '/images/brands/5ifty-og.png', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image', images: ['/images/brands/5ifty-og.png'] },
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
