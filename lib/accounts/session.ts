import { auth, currentUser } from '@clerk/nextjs/server'
import { profileFromClerkUser, type ClerkProfile } from './clerk-event'

export async function readClerkUserId(): Promise<string | null> {
  try {
    const { userId } = await auth()
    return userId
  } catch {
    return null
  }
}

export async function readClerkProfile(): Promise<ClerkProfile | null> {
  try {
    const { userId } = await auth()
    if (!userId) return null
    const user = await currentUser()
    if (!user) return null
    return profileFromClerkUser(user)
  } catch {
    return null
  }
}
