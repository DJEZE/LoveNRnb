

const nextConfig = {
  async redirects() {
    return [
      { source: '/live/charlotte', destination: '/live', permanent: false },
      { source: '/buy/:slug((?!success$)[^/]+)', destination: '/e/:slug', permanent: false },
    ]
  },
  async headers() {
    const privateHeaders = [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex' },
    ]
    return [
      { source: '/buy', headers: privateHeaders },
      { source: '/buy/:path*', headers: privateHeaders },
      { source: '/pass', headers: privateHeaders },
      { source: '/pass/:path*', headers: privateHeaders },
    ]
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'files.stripe.com',
      },
      {
        protocol: 'https',
        hostname: '**.stripe.com',
      },
      {
        protocol: 'https',
        hostname: 'stripe-camo.global.ssl.fastly.net',
      },
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
      },
    ],
  },
}

export default nextConfig
