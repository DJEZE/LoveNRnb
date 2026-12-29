import type { Metadata } from 'next'
import { brandAlternates } from '@/lib/brands/domains'
import { DjezeFooter } from '@/components/djeze/Footer'
import { DjezeNav } from '@/components/djeze/Nav'

const description = 'DJEZE (Ugwueze Eze): DJ, curator and founder of LoveNRnB and Fifty Hospitality. 100+ events produced, 75,000+ attendees.'

export const metadata: Metadata = {
  alternates: brandAlternates('/djeze'),
  title: { default: 'DJEZE', template: '%s · DJEZE' },
  description,
  icons: { icon: '/images/sponsors/DJEZELogo.png' },
  openGraph: { type: 'website', siteName: 'DJEZE', title: 'DJEZE', description, images: [{ url: '/images/artists/djeze.jpg' }] },
  twitter: { card: 'summary_large_image', title: 'DJEZE', description, images: ['/images/artists/djeze.jpg'] },
}

export default function DjezeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-black text-white">
      <DjezeNav />
      <main>{children}</main>
      <DjezeFooter />
    </div>
  )
}
