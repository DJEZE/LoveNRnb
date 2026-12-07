'use client'

import { useStaleBuildReload } from '@/lib/use-stale-build-reload'

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useStaleBuildReload(error)

  return (
    <div className="min-h-screen bg-black flex items-center justify-center px-6">
      <div className="text-center max-w-sm">
        <p className="font-body text-xs uppercase tracking-[0.2em] text-[#CC0000] mb-3">Something went wrong</p>
        <p className="font-body text-sm text-zinc-500 mb-6">Please try refreshing the page.</p>
        <button
          onClick={reset}
          className="inline-flex items-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-[#CC0000] hover:bg-red-700 transition-colors"
        >
          Try Again
        </button>
      </div>
    </div>
  )
}
