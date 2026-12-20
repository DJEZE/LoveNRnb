import type { Metadata, Viewport } from 'next'
import { Barlow_Condensed, Inter, DM_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { ShopProviders } from '@/components/shop/ShopProviders'
import { SiteAnalytics } from '@/components/SiteAnalytics'
import { UtmCapture } from '@/components/UtmCapture'
import { MetaLayloClicks } from '@/components/meta/MetaLayloClicks'
import { AppClerkProvider } from '@/components/AppClerkProvider'
import './globals.css'

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['700', '900'],
  variable: '--font-barlow-condensed',
  display: 'swap',
  preload: true,
})

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
  preload: false,
})

const dmMono = DM_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-dm-mono',
  display: 'swap',
  preload: false,
})

// ─── Metadata ─────────────────────────────────────────────────────────────
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lovenrnb.com'
  ),
  title: {
    default: "LoveNRnB | The South's Premier R&B Experience",
    template: '%s | LoveNRnB',
  },
  description:
    "LoveNRnB is an R&B entertainment brand behind LoveNRnB Fest (Houston's annual R&B festival) and LoveNRnB Live (national touring concert experience). Official SXSW 2027 Music Showcase Presenter.",
  keywords: [
    'LoveNRnB',
    'LoveNRnB Fest',
    'LoveNRnB Live',
    'Houston R&B Festival',
    'R&B Concert Experience',
    'SXSW 2027',
    'Houston R&B Events',
    'R&B Entertainment Brand',
    'Live R&B Music',
    'R&B Festival',
  ],
  authors: [{ name: 'LoveNRnB' }],
  creator: 'LoveNRnB',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'LoveNRnB',
    title: "LoveNRnB | The South's Premier R&B Experience",
    description:
      "LoveNRnB is an R&B entertainment brand behind LoveNRnB Fest (Houston), LoveNRnB Live (national tour), and an Official SXSW 2027 Music Showcase. The South's premier R&B experience.",
    images: [
      {
        url: '/images/hero-concert.jpg',
        width: 2000,
        height: 1333,
        alt: "LoveNRnB — The South's Premier R&B Experience",
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: "LoveNRnB | The South's Premier R&B Experience",
    description: "LoveNRnB Fest · LoveNRnB Live · SXSW 2027. The South's premier R&B experience, built in Houston.",
    images: ['/images/hero-concert.jpg'],
    creator: '@lovenrnbfest',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  manifest: '/manifest.json',
}

export const viewport: Viewport = {
  themeColor: '#080808',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
}

// ─── Layout ───────────────────────────────────────────────────────────────
export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${barlowCondensed.variable} ${inter.variable} ${dmMono.variable}`}>
      <head>
        {/* Meta (Facebook) domain verification for lovenrnb.com. Static in the server HTML head, as Meta requires. */}
        <meta name="facebook-domain-verification" content="ioxy2e5m13p02txheahdkc0l2nje1a" />
      </head>
      <body>
        <AppClerkProvider>
          <ShopProviders>
            {children}
          </ShopProviders>
        </AppClerkProvider>

        <SiteAnalytics />
        <UtmCapture />
        <MetaLayloClicks />
        <Analytics />
      </body>
    </html>
  )
}
