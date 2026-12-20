import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { eventHeroImages } from '../../lib/tickets/event-images'
import { withPhotoOverrides } from '../../lib/tickets/event-photo-overrides'

test('Beyoncé vs. Rihanna gets its four photos; other events are untouched', () => {
  const r = withPhotoOverrides('Beyonce v Rihanna', null, [])
  assert.equal(r.extra.length, 4)
  assert.equal(r.cover, r.extra[0])
  assert.deepEqual(eventHeroImages(r.cover, r.extra).length, 4, 'cover and gallery do not repeat a photo')
  assert.deepEqual(withPhotoOverrides('Houston Night', 'https://x/y.jpg', ['https://x/z.jpg']), { cover: 'https://x/y.jpg', extra: ['https://x/z.jpg'] })
})

test('an admin cover and photos stay first; running the SQL as well does not duplicate', () => {
  const sqlPhotos = withPhotoOverrides('Beyoncé vs Rihanna', null, []).extra
  const r = withPhotoOverrides('Beyoncé vs Rihanna', 'https://blob/cover.jpg', ['https://blob/a.jpg', ...sqlPhotos])
  assert.equal(r.cover, 'https://blob/cover.jpg')
  assert.equal(r.extra.length, 5)
  assert.equal(new Set(r.extra).size, 5)
})
