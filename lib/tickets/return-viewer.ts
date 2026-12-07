import { readClerkUserId } from '@/lib/accounts/session'
import { viewerForClerkUser } from '@/lib/accounts/sync'
import type { ReturnViewer } from './return-order'

export async function currentReturnViewer(): Promise<{ userId: string | null; viewer: ReturnViewer }> {
  const userId = await readClerkUserId()
  if (!userId) return { userId: null, viewer: null }
  const account = await viewerForClerkUser(userId)
  if (account.deleted) return { userId: null, viewer: null }
  return {
    userId,
    viewer: { clerkUserId: account.clerkUserId, customerId: account.customerId },
  }
}
