import type { Metadata } from 'next'
import { CQNav } from '@/components/closequarterz/CQNav'
import { CQFooter } from '@/components/closequarterz/CQFooter'

export const metadata: Metadata = {
  title: { default: 'Close Quarterz', template: '%s — Close Quarterz' },
  description: 'Up close. Unfiltered. Unforgettable. An in-person music experience blending live artists and DJs in Houston. A LoveNRnB property.',
  openGraph: {
    siteName: 'Close Quarterz',
    images: [{ url: '/images/cq-og.jpg', width: 1200, height: 630 }],
  },
}

export default function CloseQuarterzLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-[#070707] min-h-screen text-white">
      <CQNav />
      {children}
      <CQFooter />
    </div>
  )
}
