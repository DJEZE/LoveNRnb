import type { Metadata } from 'next'
import { Archivo } from 'next/font/google'
import { FhgBase } from '@/components/fhg/base'
import { FhgErrors } from '@/components/fhg/Errors'
import { FhgFooter } from '@/components/fhg/Footer'
import { FhgNav } from '@/components/fhg/Nav'
import { TheaterProvider } from '@/components/fhg/Theater'
import { JsonLd } from '@/components/fhg/ui'
import { DEFAULT_SETTINGS, loadSettings, siteBrands } from '@/lib/fhg/settings'
import { absolute, FHG_NAME, fhgOrigin } from '@/lib/fhg/page'
import { TICKETS } from '@/lib/fhg/brands'
import './fifty.css'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-fhg', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL(new URL(fhgOrigin()).origin),
  title: { default: FHG_NAME, template: `%s | ${FHG_NAME}` },
  description: DEFAULT_SETTINGS.seo.description,
  keywords: null, authors: [{ name: FHG_NAME }], creator: FHG_NAME, manifest: null,
  icons: { icon: '/images/brands/5ifty-icon.png', apple: '/images/brands/5ifty-icon.png' },
  openGraph: { type: 'website', siteName: FHG_NAME, title: FHG_NAME, description: DEFAULT_SETTINGS.seo.description, images: [{ url: '/images/brands/5ifty-og.png', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image', images: ['/images/brands/5ifty-og.png'], creator: '' },
}

export default async function FhgLayout({ children }: { children: React.ReactNode }) {
  const settings = await loadSettings()
  const brands = siteBrands(settings)
  return (
    <div className={`fhg min-h-screen ${archivo.variable}`}>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'Organization', name: FHG_NAME, url: fhgOrigin(), logo: absolute('/images/brands/5ifty-logo.png'), description: settings.seo.description,
        founder: { '@type': 'Person', name: 'Ugwueze Eze', jobTitle: 'Founder & CEO' }, foundingLocation: 'Houston, Texas', email: settings.contact.email,
        sameAs: settings.socials.map((s) => s.href), subOrganization: brands.map((b) => ({ '@type': 'Organization', name: b.name, description: b.description, ...(b.officialUrl ? { url: b.officialUrl } : {}) })),
      }} />
      <FhgBase>
        <TheaterProvider>
          <FhgNav brands={brands.map((b) => ({ slug: b.slug, name: b.name }))} ticketsHref={`${TICKETS}/events?utm_source=fiftyhospitality&utm_medium=brand_site`} />
          <main id="main"><FhgErrors>{children}</FhgErrors></main>
          <FhgFooter brands={brands} settings={settings} />
        </TheaterProvider>
      </FhgBase>
    </div>
  )
}
