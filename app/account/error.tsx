'use client'

import { useStaleBuildReload } from '@/lib/use-stale-build-reload'

export default function AccountError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useStaleBuildReload(error)

  return (
    <div className="px-5 pt-6 pb-10">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-10 max-w-2xl text-center">
        <p className="font-display font-black uppercase text-xl text-white mb-2">Something went wrong</p>
        <p className="font-body text-sm text-zinc-500 mb-6">
          {error.message || 'An error occurred loading your account.'}
        </p>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center h-10 px-6 font-body text-xs font-semibold uppercase tracking-[0.15em] text-white bg-[#CC0000] hover:bg-red-700 transition-colors"
        >
          Try Again
        </button>
      </div>
    </div>
  )
}
