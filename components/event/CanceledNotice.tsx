'use client'
import { useSearchParams } from 'next/navigation'

export function CanceledNotice() {
  const params = useSearchParams()
  if (params.get('canceled') !== '1') return null
  return (
    <p className="mb-6 border border-white/15 px-4 py-3 font-body text-sm text-white/70">
      No charge was made. Held seats return to the pool in about 30 minutes.
    </p>
  )
}
