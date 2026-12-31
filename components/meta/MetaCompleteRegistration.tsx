'use client'

import { useUser } from '@clerk/nextjs'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { COMPLETE_REGISTRATION_PARAMS, isMetaExcludedPath, takeRegistrationSlot } from '@/lib/meta/events'
import { pixelId, setAdvancedMatching, setExternalId, trackCompleteRegistration } from '@/lib/meta/pixel'
import { browserSha256 } from '@/lib/meta/visitor'

const memory = new Set<string>()

const memoryOnlyStorage = {
  getItem: () => null,
  setItem: () => {},
}

/**
 * Fires CompleteRegistration once when the signed-in Clerk user was created
 * in the last few minutes. The localStorage key is the Clerk user id.
 * Pixel params stay { status, content_name }.
 */
export function useCompleteRegistration(): void {
  const { isLoaded, isSignedIn, user } = useUser()
  const pathname = usePathname() ?? ''
  const userId = user?.id
  const createdAt = user?.createdAt

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return
    if (!pixelId()) return
    let storage: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void }
    try {
      storage = window.localStorage
    } catch {
      storage = memoryOnlyStorage
    }
    const fire = takeRegistrationSlot({
      userId,
      createdAt,
      now: Date.now(),
      pathname,
      storage,
      memory,
    })
    if (!fire) return
    trackCompleteRegistration(COMPLETE_REGISTRATION_PARAMS)
  }, [isLoaded, isSignedIn, userId, createdAt, pathname])
}

/**
 * Advanced Matching for signed-in visitors: the pixel is told their account email, phone and name (hashed by
 * the pixel before sending), so every event on the site can be matched, not only checkout. Never on
 * admin, scan, pass or checkout-return pages.
 */
export function useSignedInMatching(): void {
  const { isLoaded, isSignedIn, user } = useUser()
  const pathname = usePathname() ?? ''
  const userId = user?.id ?? null
  const email = user?.primaryEmailAddress?.emailAddress ?? null
  const phone = user?.primaryPhoneNumber?.phoneNumber ?? null
  const firstName = user?.firstName ?? null
  const lastName = user?.lastName ?? null
  useEffect(() => {
    if (!isLoaded || !isSignedIn || isMetaExcludedPath(pathname)) return
    setAdvancedMatching({ email, phone, firstName, lastName })
  }, [isLoaded, isSignedIn, pathname, email, phone, firstName, lastName])

  // The account's hashed ID replaces the guest one, and goes away again on sign-out.
  useEffect(() => {
    if (!isLoaded) return
    if (!userId) { setExternalId(null, 'account'); return }
    let current = true
    void browserSha256(userId).then((hashed) => { if (current) setExternalId(hashed, 'account') })
    return () => { current = false }
  }, [isLoaded, userId])
}

export function MetaCompleteRegistration() {
  useCompleteRegistration()
  useSignedInMatching()
  return null
}
