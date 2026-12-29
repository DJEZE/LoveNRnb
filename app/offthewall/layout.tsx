import type { Metadata } from 'next'
import { brandAlternates } from '@/lib/brands/domains'
import { OTWNav } from '@/components/offthewall/OTWNav'
import { OTWFooter } from '@/components/offthewall/OTWFooter'

export const metadata: Metadata = {
  alternates: brandAlternates('/offthewall'),
  title: { default: 'OffTheWall', template: '%s — OffTheWall' },
  description: 'Multi-genre nightlife & cultural experiences. Hip-hop. R&B. Afrobeats. Dancehall. House. A LoveNRnB property.',
  openGraph: {
    type: 'website',
    siteName: 'OffTheWall',
    images: [{ url: '/images/offthewall-logo.png', width: 1200, height: 630 }],
  },
}

export default function OffTheWallLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-black min-h-screen text-white">
      <OTWNav />
      {children}
      <OTWFooter />
    </div>
  )
}
