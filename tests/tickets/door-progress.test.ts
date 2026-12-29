import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scanProgress } from '../../mobile/src/lib/door-cache'

test('door progress counts scanned and left', () => {
  assert.deepEqual(scanProgress([]), { scannedCount: 0, totalCount: 0, leftCount: 0, percent: 0 })
  assert.deepEqual(scanProgress([{ checkedIn: true }, { checkedIn: false }, { checkedIn: false }, { checkedIn: false }]), { scannedCount: 1, totalCount: 4, leftCount: 3, percent: 25 })
})
