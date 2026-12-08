import type { Metadata } from 'next'
import { CQNav } from '@/components/closequarterz/CQNav'
import { CQFooter } from '@/components/closequarterz/CQFooter'

export const metadata: Metadata = {
  title: { default: 'Close Quarterz', template: '%s — Close Quarterz' },
  description: 'An intimate platform for artists, DJs and the culture. Live sessions, DJ sets, and artist discovery by LoveNRnB.',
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
