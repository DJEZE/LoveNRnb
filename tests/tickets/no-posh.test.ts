import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { EventLineup } from '../../components/event/EventLineup'
import { FESTIVAL_TICKETS_HREF } from '../../lib/site-links'
import { eventHeroImages } from '../../lib/tickets/event-images'
import { publicLineup } from '../../lib/tickets/performers'
import { isPoshVipUrl, stripPoshUrls, usableExternalUrl } from '../../lib/tickets/posh'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const blockedHost = ['posh', 'vip'].join('.')
const blocked = `https://${blockedHost}/e/festival`
const blockedPhoto = `https://www.${blockedHost}/photo.jpg`

test('public code does not name the old ticket host', () => {
  const files: string[] = []
  for (const dir of ['app', 'components', 'lib']) {
    walk(path.join(root, dir), files)
  }
  const hits = files.filter((file) => fs.readFileSync(file, 'utf8').toLowerCase().includes(blockedHost))
  assert.deepEqual(hits.map((file) => path.relative(root, file)), [])
})

test('festival ticket buttons stay on our events page', () => {
  assert.equal(FESTIVAL_TICKETS_HREF, '/events')
  assert.equal(FESTIVAL_TICKETS_HREF.includes(blockedHost), false)
})

test('stored old-ticket URLs are not public links, images, or copy', () => {
  assert.equal(isPoshVipUrl(blocked), true)
  assert.equal(isPoshVipUrl(`https://embed.${blockedHost}/checkout/festival`), true)
  assert.equal(isPoshVipUrl(`//${blockedHost}/e/festival`), true)
  assert.equal(isPoshVipUrl(`https://not${blockedHost}/e/festival`), false)
  assert.equal(isPoshVipUrl(`https://${blockedHost}.evil.com/e/festival`), false)
  assert.equal(isPoshVipUrl('Posh'), false)
  assert.equal(usableExternalUrl(blocked), null)
  assert.equal(usableExternalUrl('https://example.com/dj'), 'https://example.com/dj')

  const copy = 'Doors at 9.\nMore at https://lovenrnb.com/e/sample'
  assert.equal(stripPoshUrls(copy), copy)
  const stripped = stripPoshUrls(`Tickets ${blocked} tonight.`)
  assert.equal(stripped, 'Tickets tonight.')
  assert.equal(stripped.toLowerCase().includes(blockedHost), false)

  const lineup = publicLineup([
    { id: 'p', name: 'Pat', role: 'DJ', photoUrl: blockedPhoto, linkUrl: blocked, sortOrder: 0 },
    { id: 'a', name: 'Ada', role: 'Host', photoUrl: null, linkUrl: 'https://example.com/ada', sortOrder: 1 },
  ])
  assert.equal(lineup[0].linkUrl, null)
  assert.equal(lineup[0].photoUrl, null)
  assert.equal(lineup[0].name, 'Pat')
  assert.equal(lineup[1].linkUrl, 'https://example.com/ada')

  assert.deepEqual(eventHeroImages(blocked, [blockedPhoto, 'https://cdn.example.com/stage.jpg']), [
    'https://cdn.example.com/stage.jpg',
  ])
})

test('event lineup cards do not render an old ticket link', () => {
  const blockedCard = renderToStaticMarkup(createElement(EventLineup, {
    performers: [{ id: '1', name: 'Ada', role: 'DJ', photoUrl: blockedPhoto, linkUrl: blocked }],
  }))
  assert.equal(blockedCard.toLowerCase().includes(blockedHost), false)
  assert.equal(blockedCard.includes('<a '), false)
  assert.match(blockedCard, /Ada/)

  const allowed = renderToStaticMarkup(createElement(EventLineup, {
    performers: [{ id: '2', name: 'Bea', role: 'Host', photoUrl: null, linkUrl: 'https://example.com/bea' }],
  }))
  assert.match(allowed, /https:\/\/example.com\/bea/)
  assert.match(allowed, /More info/)
})

function walk(dir: string, out: string[]) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (/\.(tsx?|jsx?|mjs|cjs|json|css|md)$/.test(entry.name)) out.push(full)
  }
}
