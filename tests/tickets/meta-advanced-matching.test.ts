import './env'
import assert from 'node:assert/strict'
import test from 'node:test'

test('advanced matching calls fbq init with normalized em/ph/fn/ln, once per buyer, nothing when empty', async () => {
  const calls: unknown[][] = []
  ;(globalThis as unknown as { window: unknown }).window = { fbq: (...args: unknown[]) => { calls.push(args) } }
  const { setAdvancedMatching } = await import('../../lib/meta/pixel')
  setAdvancedMatching({ email: ' Jo@Example.COM ', phone: '(512) 555-0142', firstName: 'Jo', lastName: 'Rivera' })
  assert.deepEqual(calls, [['init', '2069390263954070', { em: 'jo@example.com', ph: '15125550142', fn: 'jo', ln: 'rivera' }]])
  setAdvancedMatching({ email: 'jo@example.com', phone: '5125550142', firstName: 'JO', lastName: 'rivera ' })
  assert.equal(calls.length, 1, 'same buyer is not sent twice')
  setAdvancedMatching({ email: 'not-an-email', phone: '123' })
  assert.equal(calls.length, 1, 'nothing valid, nothing sent')
  setAdvancedMatching({ email: 'other@example.com' })
  assert.deepEqual(calls[1], ['init', '2069390263954070', { em: 'other@example.com' }])
  setAdvancedMatching({ email: 'other@example.com', gender: 'FEMALE' })
  assert.deepEqual(calls[2], ['init', '2069390263954070', { em: 'other@example.com', ge: 'f' }])
  setAdvancedMatching({ email: 'other@example.com', gender: 'PREFER_NOT_TO_SAY' })
  assert.deepEqual(calls[3], ['init', '2069390263954070', { em: 'other@example.com' }], 'changing it to "prefer not to say" stops sending it')
})
