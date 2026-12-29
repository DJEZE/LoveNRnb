import type { Metadata } from 'next'
import { FHG_ORIGIN } from '@/lib/fhg/brands'
import { FF } from '@/lib/fiftyfridays/config'

const description = 'Every Friday at Supreme, Houston. Ladies free with RSVP, section reservations and birthday sections. 18+ to enter, 21+ to drink.'
export const metadata: Metadata = {
  title: { absolute: 'FIFTY FRIDAYS at Supreme, Houston' }, description,
  icons: { icon: '/images/brands/5ifty-fridays-icon.png', apple: '/images/brands/5ifty-fridays-icon.png' },
  openGraph: { type: 'website', siteName: FF.name, title: 'FIFTY FRIDAYS at Supreme, Houston', description, images: [{ url: '/images/brands/5ifty-fridays-og.png', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image', images: ['/images/brands/5ifty-fridays-og.png'] },
  // Every date is the same page to a search engine.
  alternates: { canonical: `${FHG_ORIGIN}/fiftyfridays` },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
