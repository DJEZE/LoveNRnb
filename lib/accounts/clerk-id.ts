const CLERK_USER_ID = /^user_[A-Za-z0-9]+$/

export function clerkUserIdFromMetadata(metadata: Record<string, string>): string | null {
  const id = metadata.clerk_user_id ?? ''
  return CLERK_USER_ID.test(id) ? id : null
}

export function clerkUserMetadata(clerkUserId: string | null | undefined): Record<string, string> {
  if (!clerkUserId || !CLERK_USER_ID.test(clerkUserId)) return {}
  return { clerk_user_id: clerkUserId }
}
