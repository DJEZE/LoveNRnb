import assert from 'node:assert/strict'
import test from 'node:test'
import { googlePlaces } from '../../lib/places/google'
import { placeDetails, suggestPlaces } from '../../lib/places'
import { addressFromComponents } from '../../lib/places/types'

test('a place address is street, city, state, and ZIP', () => {
  const place = addressFromComponents([
    { longText: '100', shortText: '100', types: ['street_number'] },
    { longText: 'Sample Street', shortText: 'Sample St', types: ['route'] },
    { longText: 'Houston', shortText: 'Houston', types: ['locality', 'political'] },
    { longText: 'Texas', shortText: 'TX', types: ['administrative_area_level_1'] },
    { longText: '77002', shortText: '77002', types: ['postal_code'] },
  ], 'The Example Hall')
  assert.deepEqual(place, {
    name: 'The Example Hall',
    address: '100 Sample Street',
    city: 'Houston',
    state: 'TX',
    postalCode: '77002',
  })
})

test('autocomplete stays quiet when the maps key is missing', async () => {
  const missing = await suggestPlaces('100 Sample', 'session-1', null)
  assert.deepEqual(missing, { enabled: false, suggestions: [] })
  const details = await placeDetails('place-1', 'session-1', null)
  assert.deepEqual(details, { enabled: false, place: null })
})

test('the Google client reads suggestions and place details', async () => {
  const calls: string[] = []
  const client = googlePlaces('test-key', async (url, init) => {
    calls.push(url)
    const key = new Headers(init?.headers).get('X-Goog-Api-Key')
    assert.equal(key, 'test-key')
    if (url.includes('autocomplete')) {
      return new Response(JSON.stringify({
        suggestions: [{ placePrediction: { placeId: 'place-1', text: { text: '100 Sample Street, Houston, TX' } } }],
      }))
    }
    return new Response(JSON.stringify({
      displayName: { text: 'The Example Hall' },
      addressComponents: [
        { longText: '100', shortText: '100', types: ['street_number'] },
        { longText: 'Sample Street', shortText: 'Sample St', types: ['route'] },
        { longText: 'Houston', shortText: 'Houston', types: ['locality'] },
        { longText: 'Texas', shortText: 'TX', types: ['administrative_area_level_1'] },
        { longText: '77002', shortText: '77002', types: ['postal_code'] },
      ],
    }))
  })
  const suggestions = await client.autocomplete({ query: '100 Sample', sessionToken: 'session-1' })
  assert.deepEqual(suggestions, [{ placeId: 'place-1', label: '100 Sample Street, Houston, TX' }])
  const place = await client.details({ placeId: 'place-1', sessionToken: 'session-1' })
  assert.equal(place?.address, '100 Sample Street')
  assert.equal(place?.state, 'TX')
  assert.equal(calls.length, 2)
})
