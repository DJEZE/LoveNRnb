import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { metaBrandParams, sourceDomain } from '../../lib/meta/brand-params'
import { buildCapiPurchasePayload } from '../../lib/meta/capi'
import { browserPurchase } from '../../lib/meta/events'

test('Meta brand tags: brand, brand_id, source domain, city, venue; no buyer data', () => {
  const tags = metaBrandParams({ hostName: 'DJEZE & Friends', hostSlug: 'djeze-and-friends', eventId: 'e1', eventName: 'DJEZE & Friends', city: 'Houston', venue: 'Bald Kitty', source: sourceDomain('djeze', 'brand_site') })
  assert.deepEqual(tags, { brand: 'DJEZE & Friends', brand_id: 'djeze-and-friends', source_domain: 'djeze.com', event_id: 'e1', event_name_custom: 'DJEZE & Friends', event_city: 'Houston', event_venue: 'Bald Kitty' })
  assert.equal(sourceDomain('fiftyhospitality', 'brand_site'), 'fiftyhospitality.com')
  assert.equal(sourceDomain('instagram', 'social'), 'lovenrnb.com')
  assert.deepEqual(metaBrandParams({}), {})
})

test('server and browser Purchase carry the same brand tags, standard fields unchanged', () => {
  const brand = metaBrandParams({ hostName: 'Fifty Hospitality', hostSlug: 'fifty-hospitality', city: 'Houston', venue: 'Supreme', source: 'fiftyhospitality.com' })
  const server = buildCapiPurchasePayload({ paymentIntentId: 'pi_1', eventName: 'Fri', eventSlug: 'fri', contentIds: ['e1'], value: 23.49, currency: 'USD', numItems: 1, user: {}, brand })
  const cd = (server.data as { custom_data: Record<string, unknown>; event_id: string }[])[0]
  assert.equal(cd.custom_data.brand, 'Fifty Hospitality')
  assert.equal(cd.custom_data.source_domain, 'fiftyhospitality.com')
  assert.equal(cd.custom_data.value, 23.49)
  assert.equal(cd.custom_data.currency, 'USD')
  const browser = browserPurchase({ status: 'succeeded', paymentIntentId: 'pi_1', totalCents: 2349, contentName: 'Fri', contentId: 'e1', numItems: 1, brand })!
  assert.equal(browser.eventId, cd.event_id) // still deduplicated
  assert.equal(browser.params.brand, 'Fifty Hospitality')
  assert.equal(browser.params.event_venue, 'Supreme')
})
