import crypto from 'node:crypto'
import { del, put } from '@vercel/blob'
import { bustGuestlistCache, guestlistSlugsForCustomer } from '@/lib/tickets/guestlist'
import { getPrisma } from '@/lib/tickets/db'

export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024

const STORAGE_ERROR = 'Image storage is not configured. Connect a Vercel Blob store to this project.'

export class PhotoStorageError extends Error {
  constructor(message = STORAGE_ERROR) {
    super(message)
    this.name = 'PhotoStorageError'
  }
}

export type ProfileImageKind = {
  contentType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'image/heif'
  extension: 'jpg' | 'png' | 'webp' | 'heic' | 'heif'
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs'])
const HEIF_BRANDS = new Set(['heif', 'mif1', 'msf1'])
const EXTENSIONS = new Set<ProfileImageKind['extension']>(['jpg', 'png', 'webp', 'heic', 'heif'])

export type PhotoActor = { customerId: string; clerkUserId: string }

export type PhotoStore = {
  put(pathname: string, body: Uint8Array, contentType: string): Promise<{ url: string }>
  del(url: string): Promise<void>
}

export type PhotoChange =
  | { ok: true; imageUrl: string | null }
  | { ok: false; status: number; error: string }

/** JPEG, PNG, WebP, and HEIC/HEIF from the file bytes. The name and the claimed type are ignored. */
export function detectProfileImage(bytes: Uint8Array): ProfileImageKind | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { contentType: 'image/jpeg', extension: 'jpg' }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { contentType: 'image/png', extension: 'png' }
  }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return { contentType: 'image/webp', extension: 'webp' }
  }
  if (ascii(bytes, 4, 4) === 'ftyp') {
    const brand = ascii(bytes, 8, 4).toLowerCase()
    if (HEIC_BRANDS.has(brand)) return { contentType: 'image/heic', extension: 'heic' }
    if (HEIF_BRANDS.has(brand)) return { contentType: 'image/heif', extension: 'heif' }
  }
  return null
}

export function profilePhotoProblem(bytes: Uint8Array): string | null {
  if (bytes.byteLength > PROFILE_PHOTO_MAX_BYTES) return 'That photo is over 5 MB. Choose a smaller one.'
  if (!detectProfileImage(bytes)) return 'Use a JPEG, PNG, WebP, or HEIC photo.'
  return null
}

/** Random object path. It never includes an email, name, or account id. */
export function newProfilePhotoPath(extension: string, randomId = crypto.randomUUID()): string {
  if (!EXTENSIONS.has(extension as ProfileImageKind['extension'])) throw new Error('Unsupported photo type')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(randomId)) {
    throw new Error('Photo path must be random')
  }
  return `profiles/${randomId}.${extension}`
}

/** True for a profile object in this project's Vercel Blob store. Event images live under events/. */
export function isStoredProfileBlob(value: string | null | undefined): boolean {
  if (!value) return false
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return false
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    if (host !== 'blob.vercel-storage.com' && !host.endsWith('.blob.vercel-storage.com')) return false
    return url.pathname.startsWith('/profiles/')
  } catch {
    return false
  }
}

export function vercelPhotoStore(): PhotoStore {
  return {
    async put(pathname, body, contentType) {
      const token = process.env.BLOB_READ_WRITE_TOKEN?.trim()
      if (!token) throw new PhotoStorageError()
      if (!pathname.startsWith('profiles/') || pathname.includes('@') || pathname.includes('..')) {
        throw new Error('Unsupported photo path')
      }
      try {
        const blob = await put(pathname, Buffer.from(body), {
          access: 'public',
          contentType,
          addRandomSuffix: false,
          token,
        })
        return { url: blob.url }
      } catch (error) {
        const message = error instanceof Error ? error.message : ''
        if (/BLOB_READ_WRITE_TOKEN|No blob credentials|No read-write token/i.test(message)) {
          throw new PhotoStorageError()
        }
        throw error
      }
    },
    async del(url) {
      const token = process.env.BLOB_READ_WRITE_TOKEN?.trim()
      if (!token || !isStoredProfileBlob(url)) return
      await del(url, { token })
    },
  }
}

export async function discardStoredPhoto(url: string | null, store: PhotoStore = vercelPhotoStore()): Promise<void> {
  if (!isStoredProfileBlob(url) || !url) return
  try {
    await store.del(url)
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'profile_photo_delete_failed',
      error: error instanceof Error ? error.message : 'delete failed',
    }))
  }
}

/**
 * Sets or clears the signed-in customer's photo.
 * requestedCustomerId is ignored when it matches the actor, and rejected when it does not.
 * The stored URL always comes from storage, never from the request body.
 */
export async function changeProfilePhoto(input: {
  actor: PhotoActor | null
  requestedCustomerId: string | null
  action: 'set' | 'remove'
  bytes?: Uint8Array | null
  tooBig?: boolean
  store?: PhotoStore
}): Promise<PhotoChange> {
  if (!input.actor) return { ok: false, status: 401, error: 'Not logged in' }
  const requested = input.requestedCustomerId?.trim() ?? ''
  if (requested && requested !== input.actor.customerId) {
    return { ok: false, status: 403, error: 'You can only change your own photo.' }
  }

  if (input.action === 'set') {
    if (input.tooBig) return { ok: false, status: 400, error: 'That photo is over 5 MB. Choose a smaller one.' }
    const bytes = input.bytes
    if (!bytes || bytes.byteLength === 0) return { ok: false, status: 400, error: 'Choose a photo.' }
    const problem = profilePhotoProblem(bytes)
    if (problem) return { ok: false, status: 400, error: problem }
  }

  const customer = await getPrisma().customer.findFirst({
    where: { id: input.actor.customerId, deletedAt: null },
    select: { id: true, imageUrl: true },
  })
  if (!customer) return { ok: false, status: 401, error: 'Not logged in' }

  if (input.action === 'remove') {
    await getPrisma().customer.update({
      where: { id: customer.id },
      data: { imageUrl: null },
    })
    await refreshGuestlists(customer.id, input.actor.clerkUserId)
    await discardStoredPhoto(customer.imageUrl, input.store)
    return { ok: true, imageUrl: null }
  }

  const bytes = input.bytes as Uint8Array
  const kind = detectProfileImage(bytes)
  if (!kind) return { ok: false, status: 400, error: 'Use a JPEG, PNG, WebP, or HEIC photo.' }
  const pathname = newProfilePhotoPath(kind.extension)
  const store = input.store ?? vercelPhotoStore()
  let uploaded: { url: string }
  try {
    uploaded = await store.put(pathname, bytes, kind.contentType)
  } catch (error) {
    if (error instanceof PhotoStorageError) return { ok: false, status: 503, error: STORAGE_ERROR }
    console.error(JSON.stringify({
      level: 'error',
      msg: 'profile_photo_upload_failed',
      error: error instanceof Error ? error.message : 'upload failed',
    }))
    return { ok: false, status: 500, error: 'Could not save that photo.' }
  }

  try {
    await getPrisma().customer.update({
      where: { id: customer.id },
      data: { imageUrl: uploaded.url },
    })
  } catch (error) {
    await discardStoredPhoto(uploaded.url, store)
    console.error(JSON.stringify({
      level: 'error',
      msg: 'profile_photo_save_failed',
      error: error instanceof Error ? error.message : 'save failed',
    }))
    return { ok: false, status: 500, error: 'Could not save that photo.' }
  }

  await refreshGuestlists(customer.id, input.actor.clerkUserId)
  if (customer.imageUrl && customer.imageUrl !== uploaded.url) {
    await discardStoredPhoto(customer.imageUrl, store)
  }
  return { ok: true, imageUrl: uploaded.url }
}

async function refreshGuestlists(customerId: string, clerkUserId: string): Promise<void> {
  try {
    const slugs = await guestlistSlugsForCustomer(customerId, clerkUserId)
    bustGuestlistCache(slugs)
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'guestlist_cache_bust_failed',
      error: error instanceof Error ? error.message : 'cache bust failed',
    }))
  }
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) return false
  }
  return true
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return ''
  let out = ''
  for (let i = 0; i < length; i += 1) out += String.fromCharCode(bytes[offset + i] ?? 0)
  return out
}
