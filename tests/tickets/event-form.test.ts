import assert from 'node:assert/strict'
import test from 'node:test'
import { founderConfirmedAfter, imageUrlsAfterUpload } from '../../lib/admin/event-form'
import { parseInventoryCap } from '../../lib/admin/tickets'
import { formatEventSchedule } from '../../lib/tickets/event-display'
import { EVENT_TIME_ZONE, formatChicagoDate, utcToZonedInput, zonedLocalToUtc } from '../../lib/tickets/zoned-time'
import { formatEventDate } from '../../lib/utils'

test('founder confirmation changes only on a direct user click', () => {
  assert.equal(founderConfirmedAfter(false, 'user-click', true), true)
  assert.equal(founderConfirmedAfter(true, 'user-click', false), false)
  assert.equal(founderConfirmedAfter(false, 'upload', true), false)
  assert.equal(founderConfirmedAfter(false, 'rehydrate', true), false)
  assert.equal(founderConfirmedAfter(true, 'upload', false), true)
  assert.equal(founderConfirmedAfter(true, 'rehydrate', false), true)
})

test('an image upload response cannot confirm the event or replace urls with extra fields', () => {
  const current = ['https://example.com/cover.jpg']
  const blob = {
    url: 'https://blob.example/events/photo.jpg',
    founderConfirmed: true,
    confirmation: 'founder_confirmed',
    checked: true,
  }
  assert.deepEqual(imageUrlsAfterUpload(current, blob), current)
  assert.deepEqual(imageUrlsAfterUpload(current, [blob.url, '  ', 12]), [...current, blob.url])
  assert.equal(founderConfirmedAfter(false, 'upload', blob.founderConfirmed), false)
})

test('tier capacity is a positive whole number and blank does not become 500', () => {
  assert.equal(parseInventoryCap(''), null)
  assert.equal(parseInventoryCap('   '), null)
  assert.equal(parseInventoryCap(undefined), null)
  assert.equal(parseInventoryCap(0), null)
  assert.equal(parseInventoryCap(-1), null)
  assert.equal(parseInventoryCap(1.5), null)
  assert.equal(parseInventoryCap('12.5'), null)
  assert.equal(parseInventoryCap('abc'), null)
  assert.equal(parseInventoryCap(true), null)
  assert.equal(parseInventoryCap(12), 12)
  assert.equal(parseInventoryCap('40'), 40)
  assert.equal(parseInventoryCap(500), 500)
})

test('a stored Chicago start time round-trips and is not a day late', () => {
  const summer = zonedLocalToUtc('2026-06-15T21:00', EVENT_TIME_ZONE)
  assert.ok(summer)
  assert.equal(summer.toISOString(), '2026-06-16T02:00:00.000Z')
  assert.equal(utcToZonedInput(summer, EVENT_TIME_ZONE), '2026-06-15T21:00')
  assert.equal(formatChicagoDate(summer), 'Jun 15, 2026')
  assert.equal(formatEventDate(summer.toISOString()), 'June 15, 2026')
  const schedule = formatEventSchedule(summer.toISOString(), null)
  assert.match(schedule.date, /Jun 15, 2026/)
  assert.match(schedule.time, /9:00 PM/)

  const winter = zonedLocalToUtc('2026-01-15T21:00', EVENT_TIME_ZONE)
  assert.ok(winter)
  assert.equal(winter.toISOString(), '2026-01-16T03:00:00.000Z')
  assert.equal(utcToZonedInput(winter, EVENT_TIME_ZONE), '2026-01-15T21:00')
  assert.equal(formatChicagoDate(winter), 'Jan 15, 2026')

  assert.equal(formatEventDate('2025-02-14'), 'February 14, 2025')
})
