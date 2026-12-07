import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/admin/', '/admin/login', '/sign-in', '/sign-up', '/buy/', '/buy/success', '/shop/success', '/pass/'],
    },
    sitemap: 'https://lovenrnb.com/sitemap.xml',
  }
}
