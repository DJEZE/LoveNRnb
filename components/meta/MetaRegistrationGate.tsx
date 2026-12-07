'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState, type ComponentType } from 'react'
import { shouldMountRegistrationTracker } from '@/lib/meta/events'

function clerkSessionPresent(): boolean {
  if (typeof document === 'undefined') return false
  const uat = document.cookie.split('; ').find((part) => part.startsWith('__client_uat='))
  return !!uat && !uat.endsWith('=0')
}

/**
 * Loads the Clerk user hook only after a session cookie exists, or on the
 * sign-in / sign-up / account routes. Anonymous marketing pages stay free of it.
 */
export function MetaRegistrationGate() {
  const pathname = usePathname() ?? ''
  const [sessionPresent, setSessionPresent] = useState(false)
  const [Tracker, setTracker] = useState<ComponentType | null>(null)
  const mount = shouldMountRegistrationTracker(pathname, sessionPresent)

  useEffect(() => {
    const present = clerkSessionPresent()
    setSessionPresent(present)
    if (!shouldMountRegistrationTracker(pathname, present)) return
    let cancelled = false
    void import('@/components/meta/MetaCompleteRegistration').then((mod) => {
      if (!cancelled) setTracker(() => mod.MetaCompleteRegistration)
    })
    return () => {
      cancelled = true
    }
  }, [pathname])

  if (!mount || !Tracker) return null
  return <Tracker />
}
