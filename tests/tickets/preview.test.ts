import './env'
import assert from 'node:assert/strict'
import { isValidElement, type ReactNode } from 'react'
import { PublicEventPage, eventPageMetadata } from '../../components/event/PublicEventPage'
import { TicketSheet } from '../../components/event/TicketSheet'
import { createSession, hashPassword } from '../../lib/admin/auth'
import { createMultiTicketCheckout } from '../../lib/tickets/checkout-multi'
import { getPrisma } from '../../lib/tickets/db'
import { resolveEventView } from '../../lib/tickets/preview'
import { buyer, createTier, fakePayments, resetDb, serial } from './helpers'

const ADMIN_EMAIL = 'preview-qa@lovenrnb.com'

function collect(node: ReactNode, acc: { text: string; buyEnabled: boolean[]; embedded: boolean[] }) {
  if (node == null || typeof node === 'boolean') return
  if (typeof node === 'string' || typeof node === 'number') {
    acc.text += String(node)
    return
  }
  if (Array.isArray(node)) {
    for (const child of node) collect(child, acc)
    return
  }
  if (!isValidElement(node)) return
  if (node.type === TicketSheet) {
    const props = node.props as { enabled?: boolean; embeddedCheckout?: boolean }
    acc.buyEnabled.push(Boolean(props.enabled))
    acc.embedded.push(Boolean(props.embeddedCheckout))
  }
  collect((node.props as { children?: ReactNode }).children, acc)
}

async function adminCookie() {
  const prisma = getPrisma()
  await prisma.adminSession.deleteMany({ where: { adminUser: { email: ADMIN_EMAIL } } })
  await prisma.adminUser.deleteMany({ where: { email: ADMIN_EMAIL } })
  const admin = await prisma.adminUser.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash: await hashPassword('local-test-password'),
      role: 'admin',
    },
  })
  return createSession(admin.id)
}

async function removeAdmin() {
  const prisma = getPrisma()
  await prisma.adminSession.deleteMany({ where: { adminUser: { email: ADMIN_EMAIL } } })
  await prisma.adminUser.deleteMany({ where: { email: ADMIN_EMAIL } })
}

serial('a draft event page 404s without an admin session', async () => {
  await resetDb()
  await createTier({ status: 'draft', confirmation: 'founder_confirmed', slug: 'draft-preview-night' })
  await getPrisma().event.update({
    where: { slug: 'draft-preview-night' },
    data: { name: 'Secret draft night' },
  })
  await createTier({ slug: 'public-preview-night' })

  assert.equal(await resolveEventView({ slug: 'draft-preview-night', preview: false, sessionToken: '' }), null)
  assert.equal(await resolveEventView({ slug: 'draft-preview-night', preview: true, sessionToken: '' }), null)
  assert.equal(await resolveEventView({
    slug: 'draft-preview-night',
    preview: true,
    sessionToken: 'ab'.repeat(32),
  }), null)

  const cookie = await adminCookie()
  assert.equal(await resolveEventView({
    slug: 'draft-preview-night',
    preview: false,
    sessionToken: cookie,
  }), null)

  const hidden = eventPageMetadata(null)
  assert.equal(hidden.title, 'Event')
  assert.equal(JSON.stringify(hidden).includes('Secret draft night'), false)

  const live = await resolveEventView({ slug: 'public-preview-night', preview: false, sessionToken: '' })
  assert.equal(live?.draftPreview, false)
  assert.equal(live?.event.slug, 'public-preview-night')
  if (live) {
    const publicPage = { text: '', buyEnabled: [] as boolean[], embedded: [] as boolean[] }
    collect(PublicEventPage({ event: live.event, draftPreview: false, canceled: false }), publicPage)
    assert.deepEqual(publicPage.buyEnabled, [true])
    assert.deepEqual(publicPage.embedded, [true])
  }
  await removeAdmin()
})

serial('a draft renders for an admin preview session', async () => {
  await resetDb()
  await createTier({ status: 'draft', confirmation: 'founder_confirmed', slug: 'draft-preview-night' })
  await getPrisma().event.update({
    where: { slug: 'draft-preview-night' },
    data: { name: 'Secret draft night' },
  })
  const cookie = await adminCookie()
  const view = await resolveEventView({
    slug: 'draft-preview-night',
    preview: true,
    sessionToken: cookie,
  })
  assert.ok(view)
  assert.equal(view.draftPreview, true)
  assert.equal(view.event.name, 'Secret draft night')

  const acc = { text: '', buyEnabled: [] as boolean[], embedded: [] as boolean[] }
  collect(PublicEventPage({ event: view.event, draftPreview: true, canceled: false }), acc)
  assert.match(acc.text, /Draft preview: not public yet/)
  assert.equal(acc.text.includes('Secret draft night'), true)
  assert.equal(/follow/i.test(acc.text), false)
  assert.deepEqual(acc.buyEnabled, [false])
  assert.deepEqual(acc.embedded, [false])

  const meta = eventPageMetadata(view)
  assert.equal(meta.title, 'Secret draft night')
  assert.deepEqual(meta.robots, { index: false, follow: false })
  assert.equal(meta.openGraph, undefined)
  await removeAdmin()
})

serial('checkout is refused for a draft', async () => {
  await resetDb()
  const draft = await createTier({ status: 'draft', confirmation: 'founder_confirmed', slug: 'draft-checkout' })
  const payments = fakePayments()
  const single = await buyer(1, draft.tier.id, payments.payments)
  assert.equal(single.ok, false)
  if (!single.ok) assert.equal(single.status, 404)

  const multi = await createMultiTicketCheckout({
    items: [{ ticketTypeId: draft.tier.id, quantity: 1 }],
    name: 'Draft Buyer',
    email: 'draft-buyer@example.com',
    idempotencyKey: 'draft-checkout-key',
    rateSubject: 'draft-checkout-ip',
  }, { payments: payments.payments })
  assert.equal(multi.ok, false)
  if (!multi.ok) assert.equal(multi.status, 404)
  assert.equal(await getPrisma().inventoryHold.count(), 0)
})
