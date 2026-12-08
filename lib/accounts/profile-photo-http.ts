import { NextRequest, NextResponse } from 'next/server'
import { readClerkProfile } from '@/lib/accounts/session'
import {
  changeProfilePhoto,
  PROFILE_PHOTO_MAX_BYTES,
  type PhotoActor,
  type PhotoStore,
} from '@/lib/accounts/profile-photo'
import { upsertClerkUser, viewerForClerkUser } from '@/lib/accounts/sync'

type PhotoAction = 'set' | 'remove'

export async function handleCustomerPhoto(req: NextRequest, options: {
  action: PhotoAction
  authorize?: () => Promise<PhotoActor | null>
  store?: PhotoStore
}) {
  const authorize = options.authorize ?? authorizeCustomer
  const actor = await authorize()
  if (!actor) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const body = await readPhotoBody(req)
  const result = await changeProfilePhoto({
    actor,
    requestedCustomerId: body.requestedCustomerId,
    action: options.action,
    bytes: body.bytes,
    tooBig: body.tooBig,
    store: options.store,
  })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ imageUrl: result.imageUrl })
}

async function authorizeCustomer(): Promise<PhotoActor | null> {
  const profile = await readClerkProfile()
  if (!profile) return null
  const viewer = await viewerForClerkUser(profile.clerkUserId)
  if (viewer.deleted) return null
  try {
    const customerId = viewer.customerId ?? await upsertClerkUser(profile)
    return { customerId, clerkUserId: profile.clerkUserId }
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'profile_photo_account_unavailable',
      error: error instanceof Error ? error.message : 'account lookup failed',
    }))
    return null
  }
}

async function readPhotoBody(req: NextRequest): Promise<{ requestedCustomerId: string | null; bytes: Uint8Array | null; tooBig: boolean }> {
  const contentType = req.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    const body = await req.json().catch(() => null) as { customerId?: unknown } | null
    return { requestedCustomerId: requestedId(body?.customerId), bytes: null, tooBig: false }
  }
  if (!contentType.includes('multipart/form-data') && !contentType.includes('application/x-www-form-urlencoded')) {
    return { requestedCustomerId: null, bytes: null, tooBig: false }
  }
  const form = await req.formData().catch(() => null)
  if (!form) return { requestedCustomerId: null, bytes: null, tooBig: false }
  const requestedCustomerId = requestedId(form.get('customerId'))
  const entry = form.get('file') ?? form.get('photo')
  if (!entry || typeof entry === 'string') return { requestedCustomerId, bytes: null, tooBig: false }
  if (entry.size > PROFILE_PHOTO_MAX_BYTES) return { requestedCustomerId, bytes: null, tooBig: true }
  return { requestedCustomerId, bytes: new Uint8Array(await entry.arrayBuffer()), tooBig: false }
}

function requestedId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed || null
}
