

const nextConfig = {
  async redirects() {
    return [
      // FIFTY FRIDAYS has its own page: its internal Friday records are never shown as events.
      { source: '/e/fiftyfridays-:date', destination: '/fiftyfridays/:date', permanent: false },
      { source: '/fiftyhospitality/events', destination: '/fiftyhospitality/calendar', permanent: false },
      { source: '/fiftyhospitality/videos', destination: '/fiftyhospitality/recaps', permanent: false },
      { source: '/fiftyhospitality/contact', destination: '/fiftyhospitality/partnerships', permanent: false },
      { source: '/live/charlotte', destination: '/live', permanent: false },
      { source: '/buy/:slug((?!success$)[^/]+)', destination: '/e/:slug', permanent: false },
    ]
  },
  async headers() {
    const privateHeaders = [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex' },
    ]
    // Report-only so a missed Stripe, Clerk, or analytics host cannot break checkout.
    // Enforcing headers below do not depend on those hosts.
    const contentSecurityPolicy = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      // 'self' allows the same-origin script at /_vercel/insights/script.js.
      // va.vercel-scripts.com is the development script (script.debug.js).
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://*.js.stripe.com https://m.stripe.network https://*.clerk.com https://*.clerk.accounts.dev https://challenges.cloudflare.com https://cdn.amplitude.com https://*.amplitude.com https://www.clarity.ms https://*.clarity.ms https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net https://va.vercel-scripts.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https://*.stripe.com https://files.stripe.com https://stripe-camo.global.ssl.fastly.net https://*.blob.vercel-storage.com https://*.public.blob.vercel-storage.com https://i.ytimg.com https://i.scdn.co https://*.scdn.co https://*.spotifycdn.com https://images.unsplash.com https://cdn.sanity.io https://www.facebook.com https://*.clerk.com https://img.clerk.com https://www.google-analytics.com https://www.googletagmanager.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https://api.stripe.com https://*.stripe.com https://m.stripe.network https://*.clerk.com https://*.clerk.accounts.dev https://clerk-telemetry.com https://*.amplitude.com https://*.clarity.ms https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://connect.facebook.net https://www.facebook.com https://open.spotify.com https://*.blob.vercel-storage.com https://vitals.vercel-insights.com",
      "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://*.stripe.com https://*.js.stripe.com https://m.stripe.network https://open.spotify.com https://www.youtube.com https://www.youtube-nocookie.com https://maps.google.com https://www.google.com https://*.clerk.com https://*.clerk.accounts.dev https://challenges.cloudflare.com",
      "worker-src 'self' blob:",
      "media-src 'self' blob: https://*.blob.vercel-storage.com",
    ].join('; ')
    const securityHeaders = [
      { key: 'Content-Security-Policy-Report-Only', value: contentSecurityPolicy },
      { key: 'Strict-Transport-Security', value: 'max-age=15552000; includeSubDomains' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(self), microphone=(), geolocation=(), payment=(self "https://js.stripe.com" "https://hooks.stripe.com")',
      },
    ]
    return [
      { source: '/:path*', headers: securityHeaders },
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
