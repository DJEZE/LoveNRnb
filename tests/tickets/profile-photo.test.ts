import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { DELETE, POST } from '../../app/api/customer/photo/route'
import { handleCustomerPhoto } from '../../lib/accounts/profile-photo-http'
import type { ClerkProfile } from '../../lib/accounts/clerk-event'
import {
  PROFILE_PHOTO_MAX_BYTES,
  changeProfilePhoto,
  detectProfileImage,
  newProfilePhotoPath,
  type PhotoStore,
} from '../../lib/accounts/profile-photo'
import { upsertClerkUser } from '../../lib/accounts/sync'
import { getPrisma } from '../../lib/tickets/db'
import { bustGuestlistCache, guestlistSlugsForCustomer, loadPublicGuestlist } from '../../lib/tickets/guestlist'
import { newPublicNumber } from '../../lib/tickets/public-number'
import { createTier, resetDb, serial } from './helpers'

const jpeg = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x00, 0x00,
])
const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
])
const heic = Uint8Array.from([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0x00, 0x00, 0x00, 0x00,
])

function profile(overrides: Partial<ClerkProfile> = {}): ClerkProfile {
  return {
    clerkUserId: 'user_ada1234567',
    firstName: 'Ada',
    lastName: 'Lovelace',
    phone: '+15125550100',
    primaryEmail: 'ada@example.com',
    primaryEmailVerified: true,
    ...overrides,
  }
}

function memoryStore() {
  const puts: { pathname: string; contentType: string }[] = []
  const deleted: string[] = []
  const store: PhotoStore = {
    async put(pathname, _body, contentType) {
      puts.push({ pathname, contentType })
      return { url: `https://example.public.blob.vercel-storage.com/${pathname}` }
    },
    async del(url) {
      deleted.push(url)
    },
  }
  return { puts, deleted, store }
}

function fileRequest(bytes: Uint8Array, name: string, type: string, customerId?: string) {
  const form = new FormData()
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  form.set('file', new File([copy], name, { type }))
  if (customerId) form.set('customerId', customerId)
  return new NextRequest('http://127.0.0.1:3000/api/customer/photo', { method: 'POST', body: form })
}

async function fan(input: { email: string; name: string; clerkUserId: string; imageUrl?: string | null }) {
  return getPrisma().customer.create({
    data: {
      email: input.email,
      name: input.name,
      clerkUserId: input.clerkUserId,
      imageUrl: input.imageUrl ?? null,
      emailVerified: true,
    },
  })
}

test('the account profile section can add, change, and remove a photo', () => {
  const source = readFileSync('components/account/ProfileForm.tsx', 'utf8')
  assert.match(source, /Add photo/)
  assert.match(source, /Change photo/)
  assert.match(source, /'Remove'/)
  assert.match(source, /<User/)
  assert.match(source, /rounded-full/)
  assert.match(source, /\/api\/customer\/photo/)
  const photo = readFileSync('lib/accounts/profile-photo.ts', 'utf8')
  assert.match(photo, /bustGuestlistCache\(/)
})

test('photo type comes from the file bytes, and the path is random', () => {
  assert.equal(detectProfileImage(jpeg)?.contentType, 'image/jpeg')
  assert.equal(detectProfileImage(png)?.extension, 'png')
  assert.equal(detectProfileImage(heic)?.contentType, 'image/heic')
  assert.equal(detectProfileImage(Uint8Array.from(Buffer.from('GIF89a not-a-photo'))), null)
  assert.equal(detectProfileImage(Uint8Array.from(Buffer.from('%PDF-1.4'))), null)
  const path = newProfilePhotoPath('jpg')
  assert.match(path, /^profiles\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/)
  assert.equal(path.includes('@'), false)
})

test('profile photo rejects a non-image and an oversize file', async () => {
  const actor = { customerId: 'cus_photo_unused', clerkUserId: 'user_photounused' }
  const uploads = memoryStore()
  const text = await handleCustomerPhoto(
    fileRequest(Uint8Array.from(Buffer.from('not a photo')), 'notes.jpg', 'image/jpeg'),
    { action: 'set', authorize: async () => actor, store: uploads.store },
  )
  assert.equal(text.status, 400)
  const textBody = await text.json() as { error?: string }
  assert.match(textBody.error ?? '', /JPEG, PNG, WebP, or HEIC/)
  assert.equal(uploads.puts.length, 0)

  const big = new Uint8Array(PROFILE_PHOTO_MAX_BYTES + 1)
  big.set(jpeg.subarray(0, 3), 0)
  const over = await handleCustomerPhoto(
    fileRequest(big, 'big.jpg', 'image/jpeg'),
    { action: 'set', authorize: async () => actor, store: uploads.store },
  )
  assert.equal(over.status, 400)
  const overBody = await over.json() as { error?: string }
  assert.match(overBody.error ?? '', /5 MB/)
  assert.equal(uploads.puts.length, 0)

  const direct = await changeProfilePhoto({
    actor,
    requestedCustomerId: null,
    action: 'set',
    bytes: big,
    store: uploads.store,
  })
  assert.equal(direct.ok, false)
  if (!direct.ok) assert.equal(direct.status, 400)
})

test('profile photo rejects a signed-out request', async () => {
  const post = await POST(new NextRequest('http://127.0.0.1:3000/api/customer/photo', { method: 'POST' }))
  assert.equal(post.status, 401)
  const removed = await DELETE(new NextRequest('http://127.0.0.1:3000/api/customer/photo', { method: 'DELETE' }))
  assert.equal(removed.status, 401)
})

serial('a customer cannot set another customer photo', async () => {
  await resetDb()
  const ada = await fan({ email: 'ada@example.com', name: 'Ada Lovelace', clerkUserId: 'user_ada1234567' })
  const bea = await fan({
    email: 'bea@example.com',
    name: 'Bea Santos',
    clerkUserId: 'user_bea1234567',
    imageUrl: 'https://img.clerk.com/bea.png',
  })
  const uploads = memoryStore()
  const actor = { customerId: ada.id, clerkUserId: ada.clerkUserId ?? '' }
  const posted = await handleCustomerPhoto(
    fileRequest(jpeg, 'ada.jpg', 'image/jpeg', bea.id),
    { action: 'set', authorize: async () => actor, store: uploads.store },
  )
  assert.equal(posted.status, 403)
  assert.equal(uploads.puts.length, 0)

  const json = await handleCustomerPhoto(new NextRequest('http://127.0.0.1:3000/api/customer/photo', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ customerId: bea.id, imageUrl: 'https://evil.example/a.jpg' }),
  }), { action: 'set', authorize: async () => actor, store: uploads.store })
  assert.equal(json.status, 403)

  const removed = await handleCustomerPhoto(new NextRequest('http://127.0.0.1:3000/api/customer/photo', {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ customerId: bea.id }),
  }), { action: 'remove', authorize: async () => actor, store: uploads.store })
  assert.equal(removed.status, 403)

  const adaRow = await getPrisma().customer.findUniqueOrThrow({ where: { id: ada.id } })
  const beaRow = await getPrisma().customer.findUniqueOrThrow({ where: { id: bea.id } })
  assert.equal(adaRow.imageUrl, null)
  assert.equal(beaRow.imageUrl, 'https://img.clerk.com/bea.png')
  assert.equal(uploads.deleted.length, 0)
})

serial('an uploaded photo shows on the guestlist and can be replaced or removed', async () => {
  await resetDb()
  const { event, tier } = await createTier({ slug: 'photo-night' })
  const previous = 'https://old.public.blob.vercel-storage.com/profiles/previous.jpg'
  const ada = await fan({
    email: 'ada@example.com',
    name: 'Ada Lovelace',
    clerkUserId: 'user_ada1234567',
    imageUrl: previous,
  })
  const bea = await fan({
    email: 'bea@example.com',
    name: 'Bea Santos',
    clerkUserId: 'user_bea1234567',
    imageUrl: 'https://img.clerk.com/bea.png',
  })
  const prisma = getPrisma()
  const order = await prisma.order.create({
    data: {
      publicNumber: newPublicNumber(true),
      eventId: event.id,
      email: ada.email,
      name: ada.name,
      status: 'paid',
      faceCents: 2000,
      totalCents: 2000,
      customerId: ada.id,
      clerkUserId: ada.clerkUserId,
    },
  })
  const item = await prisma.orderItem.create({
    data: {
      orderId: order.id,
      ticketTypeId: tier.id,
      quantity: 1,
      admits: 1,
      unitPriceCents: 2000,
      lineTotalCents: 2000,
    },
  })
  await prisma.ticket.create({
    data: {
      eventId: event.id,
      orderId: order.id,
      orderItemId: item.id,
      ticketTypeId: tier.id,
      ownerEmail: ada.email,
      ownerName: ada.name,
      status: 'issued',
    },
  })

  const uploads = memoryStore()
  const actor = { customerId: ada.id, clerkUserId: ada.clerkUserId ?? '' }
  const posted = await handleCustomerPhoto(
    fileRequest(png, 'lie.jpg', 'image/jpeg'),
    { action: 'set', authorize: async () => actor, store: uploads.store },
  )
  assert.equal(posted.status, 200)
  const saved = await posted.json() as { imageUrl: string }
  assert.equal(uploads.puts.length, 1)
  assert.equal(uploads.puts[0]?.contentType, 'image/png')
  assert.match(uploads.puts[0]?.pathname ?? '', /^profiles\/[0-9a-f-]{36}\.png$/)
  assert.equal((uploads.puts[0]?.pathname ?? '').includes(ada.id), false)
  assert.equal((uploads.puts[0]?.pathname ?? '').includes(ada.email), false)
  assert.equal((uploads.puts[0]?.pathname ?? '').includes(ada.clerkUserId ?? 'user_'), false)
  assert.equal(saved.imageUrl, `https://example.public.blob.vercel-storage.com/${uploads.puts[0]?.pathname}`)
  assert.deepEqual(uploads.deleted, [previous])

  const list = await loadPublicGuestlist(event.slug)
  assert.equal(list?.people.find((person) => person.name === 'Ada L.')?.imageUrl, saved.imageUrl)
  assert.deepEqual(await guestlistSlugsForCustomer(ada.id, ada.clerkUserId), [event.slug])
  assert.doesNotThrow(() => bustGuestlistCache([event.slug]))

  const replaced = await handleCustomerPhoto(
    fileRequest(jpeg, 'next.jpg', 'image/png'),
    { action: 'set', authorize: async () => actor, store: uploads.store },
  )
  assert.equal(replaced.status, 200)
  const next = await replaced.json() as { imageUrl: string }
  assert.equal(uploads.puts[1]?.contentType, 'image/jpeg')
  assert.deepEqual(uploads.deleted, [previous, saved.imageUrl])
  const beaRow = await prisma.customer.findUniqueOrThrow({ where: { id: bea.id } })
  assert.equal(beaRow.imageUrl, 'https://img.clerk.com/bea.png')

  const removed = await handleCustomerPhoto(
    new NextRequest('http://127.0.0.1:3000/api/customer/photo', { method: 'DELETE' }),
    { action: 'remove', authorize: async () => actor, store: uploads.store },
  )
  assert.equal(removed.status, 200)
  const adaRow = await prisma.customer.findUniqueOrThrow({ where: { id: ada.id } })
  assert.equal(adaRow.imageUrl, null)
  assert.deepEqual(uploads.deleted, [previous, saved.imageUrl, next.imageUrl])
  const after = await loadPublicGuestlist(event.slug)
  assert.equal(after?.people.find((person) => person.name === 'Ada L.')?.imageUrl, null)
})

serial('clerk sync does not overwrite a photo the fan uploaded', async () => {
  await resetDb()
  const uploaded = 'https://fan.public.blob.vercel-storage.com/profiles/fan.jpg'
  const createdId = await upsertClerkUser(profile({ imageUrl: 'https://img.clerk.com/first.png' }))
  const created = await getPrisma().customer.findUniqueOrThrow({ where: { id: createdId } })
  assert.equal(created.imageUrl, 'https://img.clerk.com/first.png')

  await getPrisma().customer.update({ where: { id: createdId }, data: { imageUrl: uploaded } })
  await upsertClerkUser(profile({ imageUrl: 'https://img.clerk.com/second.png' }))
  await upsertClerkUser(profile({ imageUrl: null }))
  const kept = await getPrisma().customer.findUniqueOrThrow({ where: { id: createdId } })
  assert.equal(kept.imageUrl, uploaded)

  await getPrisma().customer.create({
    data: { email: 'bea@example.com', name: 'Bea Santos', imageUrl: uploaded },
  })
  const linkedId = await upsertClerkUser(profile({
    clerkUserId: 'user_bea1234567',
    primaryEmail: 'bea@example.com',
    firstName: 'Bea',
    lastName: 'Santos',
    imageUrl: 'https://img.clerk.com/bea.png',
  }))
  const linked = await getPrisma().customer.findUniqueOrThrow({ where: { id: linkedId } })
  assert.equal(linked.imageUrl, uploaded)
  assert.equal(linked.clerkUserId, 'user_bea1234567')

  await getPrisma().customer.create({
    data: { email: 'cy@example.com', name: 'Cy Example' },
  })
  const filledId = await upsertClerkUser(profile({
    clerkUserId: 'user_cy12345678',
    primaryEmail: 'cy@example.com',
    firstName: 'Cy',
    lastName: 'Example',
    imageUrl: 'https://img.clerk.com/cy.png',
  }))
  const filled = await getPrisma().customer.findUniqueOrThrow({ where: { id: filledId } })
  assert.equal(filled.imageUrl, 'https://img.clerk.com/cy.png')
})
