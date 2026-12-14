import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultBrandDoc, docToAppContent, sanitizeBrandDoc } from '@/lib/brand-doc'
import { BRAND_KEYS, brandContent } from '@/lib/mobile-brands'
const O = 'https://www.lovenrnb.com'
for (const key of BRAND_KEYS) test(key, () => {
  const doc = defaultBrandDoc(key)
  assert.deepEqual(sanitizeBrandDoc(doc), doc)
  assert.deepEqual(JSON.parse(JSON.stringify(docToAppContent(key, doc, O))), JSON.parse(JSON.stringify(brandContent(key, O))))
})

test('sanitize rejects bad images and keeps edits', () => {
  const doc = defaultBrandDoc('live')
  assert.equal(sanitizeBrandDoc({ ...doc, heroImage: 'javascript:alert(1)' }), null)
  assert.equal(sanitizeBrandDoc({ ...doc, name: '' }), null)
  const edited = sanitizeBrandDoc({ ...doc, blocks: doc.blocks.map((b) => (b.id === 'sxsw' ? { ...b, paragraphs: ['New SXSW text'] } : b)) })
  assert.deepEqual(edited?.blocks.find((b) => b.id === 'sxsw')?.paragraphs, ['New SXSW text'])
  assert.equal(docToAppContent('live', edited!, 'https://www.lovenrnb.com').blocks.find((b) => b.id === 'sxsw')?.paragraphs?.[0], 'New SXSW text')
})
