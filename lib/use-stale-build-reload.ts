'use client'

import { useEffect } from 'react'
import { recoverStaleBuild } from '@/lib/stale-build'

/** Full reload once when a stale chunk failed. Leaves the error screen up if that already happened. */
export function useStaleBuildReload(error: unknown) {
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      if (recoverStaleBuild(error, window.sessionStorage, window.location.pathname, Date.now()) === 'reload') {
        window.location.reload()
      }
    } catch {
      // Reading sessionStorage throws in some private-mode browsers. Keep the error screen.
    }
  }, [error])
}
