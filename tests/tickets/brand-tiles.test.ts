import './env'
import assert from 'node:assert/strict'
import { brandsWithTickets } from '../../lib/mobile-brand-tiles'
import { getPublicEventBySlug } from '../../lib/tickets/catalog'
import { getPrisma } from '../../lib/tickets/db'
import { createTier, resetDb, serial } from './helpers'

const load = () => brandsWithTickets('https://example.com', false, (slug) => getPublicEventBySlug(slug, new Date()))

async function brandEvent(slug: string, brand: 'lovenrnb' | 'offthewall', tier: object = {}, event: object = {}) {
  const made = await createTier({ slug, cap: 5 })
  await getPrisma().event.update({ where: { id: made.event.id }, data: { isSample: false, brand, name: slug, ...event } })
  await getPrisma().ticketType.update({ where: { id: made.tier.id }, data: tier })
  return made
}

serial('a brand tile needs an upcoming published event with tickets on sale', async () => {
  await resetDb()
  assert.deepEqual([...await load()], [])
  await brandEvent('rnb-night', 'lovenrnb')
  await brandEvent('otw-night', 'offthewall')
  assert.deepEqual([...await load()].sort(), ['live', 'offthewall'])
})

serial('no tile when tickets are sold out, off, hidden, ended, not started, code-only, or the event is over, draft or not on sale', async () => {
  const past = new Date('2020-01-01T00:00:00Z')
  const cases: [string, object, object][] = [
    ['sold out', { soldCount: 5 }, {}],
    ['inactive', { isActive: false }, {}],
    ['hidden', { visibility: 'hidden' }, {}],
    ['code only', { visibility: 'access_code', accessCode: 'VIP' }, {}],
    ['sale ended', { saleEndsAt: past }, {}],
    ['sale not started', { saleStartsAt: new Date('2099-01-01T00:00:00Z') }, {}],
    ['door only', { kind: 'door' }, {}],
    ['event over', {}, { startsAt: past, doorsAt: past }],
    ['draft', {}, { status: 'draft' }],
    ['sales off', {}, { salesMode: 'off' }],
  ]
  for (const [name, tier, event] of cases) {
    await resetDb()
    await brandEvent('rnb-night', 'lovenrnb', tier, event)
    assert.deepEqual([...await load()], [], name)
  }
})

serial('one sold-out event does not hide a brand that has another event with tickets', async () => {
  await resetDb()
  await brandEvent('rnb-one', 'lovenrnb', { soldCount: 5 })
  await brandEvent('rnb-two', 'lovenrnb')
  await brandEvent('fest-pass', 'lovenrnb', { soldCount: 5 })
  assert.deepEqual([...await load()], ['live'])
})
