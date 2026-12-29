import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { MAIN_ORIGIN, brandOrigin, brandDomains, siteForHost } from '@/lib/brands/domains'

export default async function robots(): Promise<MetadataRoute.Robots> {
  const domains = brandDomains()
  const site = siteForHost((await headers()).get('host'), domains)
  if (site) {
    return { rules: { userAgent: '*', allow: '/', disallow: ['/api/'] }, sitemap: `${brandOrigin(site, domains)}/sitemap.xml` }
  }
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/admin/', '/admin/login', '/sign-in', '/sign-up', '/buy/', '/buy/success', '/shop/success', '/pass/'],
    },
    sitemap: `${MAIN_ORIGIN}/sitemap.xml`,
  }
}
