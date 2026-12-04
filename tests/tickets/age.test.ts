import assert from 'node:assert/strict'
import test from 'node:test'
import { ageMinimumFromStored, formatAgePolicy, parseAgeMinimum } from '../../lib/tickets/age'

test('age restriction accepts only 18+ and 21+', () => {
  assert.equal(parseAgeMinimum(21), 21)
  assert.equal(parseAgeMinimum('18+'), 18)
  assert.equal(parseAgeMinimum('21'), 21)
  assert.equal(parseAgeMinimum('all ages'), null)
  assert.equal(parseAgeMinimum('18+ event. Sample only.'), null)
  assert.equal(formatAgePolicy(21), '21+')
  assert.equal(formatAgePolicy(18), '18+')
  assert.equal(ageMinimumFromStored('18+ event. Sample only.'), 18)
  assert.equal(ageMinimumFromStored('Must be 21 to enter'), 21)
  assert.equal(ageMinimumFromStored(''), 18)
})
