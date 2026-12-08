export type ClerkProfile = {
  clerkUserId: string
  firstName: string
  lastName: string
  phone: string | null
  primaryEmail: string | null
  primaryEmailVerified: boolean
  /** Set when Clerk says whether this fan has a photo. Undefined leaves the stored photo alone. */
  imageUrl?: string | null
}

/** A real Clerk photo is https. The default avatar (hasImage false) is stored as no photo. */
export function clerkImageUrl(user: { imageUrl?: string | null; hasImage?: boolean }): string | null | undefined {
  if (user.hasImage === undefined && (user.imageUrl === undefined || user.imageUrl === null)) return undefined
  if (user.hasImage === false) return null
  const value = user.imageUrl?.trim() ?? ''
  if (!value.startsWith('https://') || value.length > 500 || value.includes('@')) return null
  return value
}

export type ClerkSyncEvent = {
  deliveryId: string
  type: 'user.created' | 'user.updated' | 'user.deleted'
  profile: ClerkProfile
}

type ParseResult =
  | { ok: true; event: ClerkSyncEvent }
  | { ok: false; ignore: boolean }

export function parseClerkEvent(raw: string, deliveryId: string): ParseResult {
  if (!deliveryId.trim()) return { ok: false, ignore: false }
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return { ok: false, ignore: true }
  }
  if (!body || typeof body !== 'object') return { ok: false, ignore: true }
  const type = (body as { type?: unknown }).type
  const data = (body as { data?: unknown }).data
  if (type !== 'user.created' && type !== 'user.updated' && type !== 'user.deleted') {
    return { ok: false, ignore: true }
  }
  if (!data || typeof data !== 'object') return { ok: false, ignore: true }
  const record = data as Record<string, unknown>
  const clerkUserId = typeof record.id === 'string' ? record.id : ''
  if (!/^user_[A-Za-z0-9]+$/.test(clerkUserId)) return { ok: false, ignore: true }
  return {
    ok: true,
    event: {
      deliveryId: deliveryId.trim(),
      type,
      profile: profileFromClerkData(record, clerkUserId),
    },
  }
}

export function profileFromClerkUser(user: {
  id: string
  firstName: string | null
  lastName: string | null
  primaryEmailAddressId: string | null
  emailAddresses: { id: string; emailAddress: string; verification: { status: string | null } | null }[]
  phoneNumbers: { phoneNumber: string }[]
  imageUrl?: string | null
  hasImage?: boolean
}): ClerkProfile {
  const primary = user.emailAddresses.find((email) => email.id === user.primaryEmailAddressId)
    ?? user.emailAddresses[0]
  return {
    clerkUserId: user.id,
    firstName: user.firstName?.trim() ?? '',
    lastName: user.lastName?.trim() ?? '',
    phone: user.phoneNumbers[0]?.phoneNumber?.trim() || null,
    primaryEmail: primary?.emailAddress?.trim().toLowerCase() || null,
    primaryEmailVerified: primary?.verification?.status === 'verified',
    imageUrl: clerkImageUrl(user),
  }
}

function profileFromClerkData(record: Record<string, unknown>, clerkUserId: string): ClerkProfile {
  const emails = Array.isArray(record.email_addresses) ? record.email_addresses : []
  const primaryId = typeof record.primary_email_address_id === 'string' ? record.primary_email_address_id : ''
  const parsed = emails.flatMap((email) => {
    if (!email || typeof email !== 'object') return []
    const row = email as Record<string, unknown>
    const address = typeof row.email_address === 'string' ? row.email_address.trim().toLowerCase() : ''
    if (!address) return []
    const verification = row.verification
    const status = verification && typeof verification === 'object'
      ? (verification as { status?: unknown }).status
      : null
    return [{
      id: typeof row.id === 'string' ? row.id : '',
      address,
      verified: status === 'verified',
    }]
  })
  const primary = parsed.find((email) => email.id === primaryId) ?? parsed[0]
  const phones = Array.isArray(record.phone_numbers) ? record.phone_numbers : []
  const phone = phones.map((item) => {
    if (!item || typeof item !== 'object') return ''
    const value = (item as { phone_number?: unknown }).phone_number
    return typeof value === 'string' ? value.trim() : ''
  }).find(Boolean) ?? null
  const imageUrl = clerkImageFromWebhook(record)
  return {
    clerkUserId,
    firstName: typeof record.first_name === 'string' ? record.first_name.trim() : '',
    lastName: typeof record.last_name === 'string' ? record.last_name.trim() : '',
    phone,
    primaryEmail: primary?.address ?? null,
    primaryEmailVerified: primary?.verified ?? false,
    ...(imageUrl !== undefined ? { imageUrl } : {}),
  }
}

function clerkImageFromWebhook(record: Record<string, unknown>): string | null | undefined {
  if (!('has_image' in record) && !('image_url' in record)) return undefined
  return clerkImageUrl({
    hasImage: typeof record.has_image === 'boolean' ? record.has_image : undefined,
    imageUrl: typeof record.image_url === 'string' ? record.image_url : null,
  })
}
