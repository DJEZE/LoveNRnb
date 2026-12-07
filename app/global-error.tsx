'use client'

import { useStaleBuildReload } from '@/lib/use-stale-build-reload'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useStaleBuildReload(error)

  return (
    <html>
      <body style={{ background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', margin: 0 }}>
        <div style={{ textAlign: 'center', padding: '2rem', maxWidth: '400px' }}>
          <p style={{ fontFamily: 'sans-serif', fontSize: '0.75rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: '#CC0000', marginBottom: '1rem' }}>
            Something went wrong
          </p>
          <p style={{ fontFamily: 'sans-serif', fontSize: '0.875rem', color: '#71717a', marginBottom: '2rem' }}>
            Please try refreshing the page.
          </p>
          <button
            onClick={reset}
            style={{ background: '#CC0000', color: '#fff', border: 'none', padding: '0.75rem 2rem', fontFamily: 'sans-serif', fontSize: '0.75rem', letterSpacing: '0.15em', textTransform: 'uppercase', cursor: 'pointer' }}
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  )
}
