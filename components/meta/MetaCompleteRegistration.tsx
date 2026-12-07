'use client'

import { useUser } from '@clerk/nextjs'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { COMPLETE_REGISTRATION_PARAMS, takeRegistrationSlot } from '@/lib/meta/events'
import { pixelId, trackCompleteRegistration } from '@/lib/meta/pixel'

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

export function MetaCompleteRegistration() {
  useCompleteRegistration()
  return null
}
