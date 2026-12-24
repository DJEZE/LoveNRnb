import './env'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { djezeEvents, residencySchedule, ticketUrl } from '../../lib/brands/djeze'
import { brandDomains, brandRoute, parseBrandDomains, siteForHost } from '../../lib/brands/domains'
import { displayHosts, hostedByLabel, hostNames, type PublicHost } from '../../lib/hosts/label'
import { slugify } from '../../lib/hosts/store'
import type { PublicEvent } from '../../lib/tickets/catalog'

const h = (slug: string, name: string): PublicHost => ({ id: `host_${slug}`, slug, name, logoUrl: null, websiteUrl: null })
const DF = h('djeze-and-friends', 'DJEZE & Friends')
const FIFTY = h('fifty-hospitality', 'Fifty Hospitality')
const OTW = h('off-the-wall', 'Off The Wall')

test('Hosted by comes from the event host links, primary first', () => {
  assert.equal(hostedByLabel({ primary: DF, cohosts: [] }), 'Hosted by DJEZE & Friends')
  assert.equal(hostedByLabel({ primary: FIFTY, cohosts: [] }), 'Hosted by Fifty Hospitality')
  assert.equal(hostedByLabel({ primary: OTW, cohosts: [] }), 'Hosted by Off The Wall')
  assert.equal(hostNames({ primary: DF, cohosts: [FIFTY] }), 'DJEZE & Friends x Fifty Hospitality')
  assert.equal(hostNames({ primary: DF, cohosts: [FIFTY, OTW] }), 'DJEZE & Friends x Fifty Hospitality x Off The Wall')
  assert.equal(hostedByLabel({ primary: null, cohosts: [FIFTY] }), null)
})

test('never auto-labels LoveNRnB: links win over brand, collab gets no guess', () => {
  // a DJEZE & Friends event whose old brand setting says lovenrnb still shows DJEZE & Friends
  assert.equal(displayHosts({ primary: DF, cohosts: [] }, 'lovenrnb').primary?.name, 'DJEZE & Friends')
  // before an admin assigns one: only an explicit brand setting is used
  assert.equal(displayHosts(null, 'lovenrnb').primary?.name, 'LoveNRnB')
  assert.equal(displayHosts(null, 'offthewall').primary?.name, 'Off The Wall')
  assert.equal(displayHosts(null, 'collab').primary, null)
  assert.equal(displayHosts(undefined, undefined).primary, null)
})

test('new hosts need no code: slugs are generated from any name', () => {
  assert.equal(slugify('DJEZE & Friends'), 'djeze-and-friends')
  assert.equal(slugify('  Supreme Saturdays!! '), 'supreme-saturdays')
})

const event = (slug: string, startsAt: string, primary: PublicHost | null, lineup: string[] = []): PublicEvent => ({
  id: slug, slug, name: slug, description: '', longDescription: null, agePolicy: '21+', heroImageUrl: null, extraImages: [], isSample: false,
  salesMode: 'onsale', startsAt, endsAt: null, doorsAt: startsAt, doorsLabel: '', showLabel: '',
  venue: { name: 'Bald Kitty', address: '', city: 'Houston', state: 'TX', postalCode: '', timezone: 'America/Chicago' },
  tiers: [], groups: [], lineup: lineup.map((name, i) => ({ id: String(i), name, role: 'dj', photoUrl: null })) as PublicEvent['lineup'],
  spotifyTrackUrl: null, brand: 'lovenrnb', hosts: { primary, cohosts: [] }, sites: [],
})

test('DJEZE & Friends page: host-based, soonest first, residency dates link to the published event', () => {
  const now = new Date('2026-12-23T12:00:00Z')
  const jan8 = event('djeze-friends-jan-8', '2027-01-09T03:00:00Z', DF) // 9pm Jan 8 in Houston
  const other = event('valentines', '2027-02-14T03:00:00Z', h('lovenrnb', 'LoveNRnB'), ['DJEZE'])
  const supreme = event('supreme', '2027-01-10T03:00:00Z', FIFTY)
  const { friends, appearances } = djezeEvents([other, supreme, jan8], now)
  assert.deepEqual(friends.map((e) => e.slug), ['djeze-friends-jan-8'])
  assert.deepEqual(appearances.map((e) => e.slug), ['djeze-friends-jan-8', 'valentines'])
  const schedule = residencySchedule(friends, now)
  assert.equal(schedule.length, 12)
  assert.equal(schedule[0].date, '2027-01-08')
  assert.equal(schedule[0].event?.slug, 'djeze-friends-jan-8')
  assert.equal(schedule[1].event, null)
  const before = process.env.NEXT_PUBLIC_SITE_URL
  process.env.NEXT_PUBLIC_SITE_URL = 'https://lovenrnb.com'
  try {
    assert.match(ticketUrl('djeze-friends-jan-8', 'djeze'), /^https:\/\/www\.lovenrnb\.com\/e\/djeze-friends-jan-8\?utm_source=djeze&utm_medium=brand_site/)
  } finally {
    process.env.NEXT_PUBLIC_SITE_URL = before
  }
})

test('brand domains: rewrites, redirects to lovenrnb.com, canonicals, nothing assumed', () => {
  const d = parseBrandDomains(JSON.stringify({
    'offthewallexp.com': '/offthewall', 'www.offthewallexp.com': '/offthewall',
    'closequarterz.com': '/closequarterz', 'djeze.com': '/djeze', 'fiftyhospitality.com': '/fiftyhospitality', 'evil.com': '/admin',
  }))
  assert.equal(d['evil.com'], undefined)
  // brand pages: same address in the bar, canonical on the brand domain
  assert.deepEqual(brandRoute('offthewallexp.com', '/', '', d), { kind: 'rewrite', path: '/offthewall', canonical: 'https://offthewallexp.com/' })
  assert.deepEqual(brandRoute('www.offthewallexp.com', '/events/', '', d), { kind: 'rewrite', path: '/offthewall/events', canonical: 'https://offthewallexp.com/events' })
  assert.deepEqual(brandRoute('closequarterz.com', '/artists/kaash', '', d), { kind: 'rewrite', path: '/closequarterz/artists/kaash', canonical: 'https://closequarterz.com/artists/kaash' })
  assert.equal((brandRoute('djeze.com', '/djeze-and-friends', '', d) as { path: string }).path, '/djeze/djeze-and-friends')
  // Fridays booking is on both domains with one canonical address; the staff portal is only on lovenrnb.com.
  for (const [h, p] of [['fiftyhospitality.com', '/fiftyfridays'], ['fiftyhospitality.com', '/fiftyfridays/2027-01-22'], ['www.lovenrnb.com', '/fiftyfridays']]) assert.deepEqual(brandRoute(h, p, '', d), { kind: 'canonical', canonical: 'https://fiftyhospitality.com/fiftyfridays' })
  assert.deepEqual(brandRoute('fiftyhospitality.com', '/fiftyfridays/team', '', d), { kind: 'redirect', url: 'https://www.lovenrnb.com/fiftyfridays/team' })
  assert.deepEqual(brandRoute('fiftyhospitality.com', '/buy/success', '?payment_intent=x', d), { kind: 'redirect', url: 'https://www.lovenrnb.com/buy/success?payment_intent=x' })
  assert.equal(brandRoute('www.lovenrnb.com', '/fiftyfridays/team', '', d), null)
  // Renamed Fifty Hospitality pages keep their old links; single video pages stay where they are.
  assert.deepEqual(brandRoute('fiftyhospitality.com', '/events', '?a=1', d), { kind: 'redirect', url: 'https://fiftyhospitality.com/calendar?a=1' })
  assert.deepEqual(brandRoute('fiftyhospitality.com', '/contact', '', d), { kind: 'redirect', url: 'https://fiftyhospitality.com/partnerships' })
  assert.equal(brandRoute('fiftyhospitality.com', '/videos/one', '', d)?.kind, 'rewrite')
  // checkout, accounts, event pages and other LoveNRnB pages go to lovenrnb.com
  assert.deepEqual(brandRoute('offthewallexp.com', '/e/party', '?utm_source=otw', d), { kind: 'redirect', url: 'https://www.lovenrnb.com/e/party?utm_source=otw' })
  for (const p of ['/account', '/buy/success', '/sign-in', '/admin', '/scan', '/pass/x', '/calendar', '/closequarterz']) {
    assert.equal(brandRoute('offthewallexp.com', p, '', d)?.kind, 'redirect', p)
  }
  // APIs and framework files untouched on every domain
  for (const p of ['/api/subscribe', '/api/webhooks/stripe', '/api/mobile/events', '/_next/data/x.json', '/robots.txt', '/sitemap.xml']) {
    assert.equal(brandRoute('djeze.com', p, '', d), null, p)
  }
  // old lovenrnb.com/offthewall URLs keep working, pointing search engines at the brand domain
  assert.deepEqual(brandRoute('www.lovenrnb.com', '/offthewall/events', '', d), { kind: 'canonical', canonical: 'https://offthewallexp.com/events' })
  assert.equal(brandRoute('www.lovenrnb.com', '/e/party', '', d), null)
  assert.equal(brandRoute('www.lovenrnb.com', '/', '', d), null)
  assert.equal(siteForHost('www.closequarterz.com', d), null)
  assert.equal(siteForHost('closequarterz.com', d), '/closequarterz')
  // unset: LoveNRnB exactly as today
  assert.deepEqual(parseBrandDomains(undefined), {})
  assert.equal(brandRoute('www.lovenrnb.com', '/offthewall', '', parseBrandDomains(undefined)), null)
})

const root = path.resolve(__dirname, '../..')

test('no hard-coded "Hosted by LoveNRnB" left in the event page or app API', () => {
  for (const f of ['components/event/PublicEventPage.tsx', 'app/api/mobile/events/[slug]/route.ts']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8')
    assert.doesNotMatch(src, /HOST_NAME\s*=\s*'LoveNRnB'/, f)
    assert.match(src, /displayHosts\(/, f)
  }
})

test('ticketing attribution is LoveNRnB, never Fifty Hospitality; the app stays LoveNRnB', () => {
  const hits = execSync(`grep -rIl "Powered by Fifty" app components lib mobile/src || true`, { cwd: root }).toString().trim()
  assert.equal(hits, '')
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'mobile/app.json'), 'utf8'))
  assert.equal(appJson.expo.name, 'LoveNRnB')
  assert.equal(appJson.expo.ios.bundleIdentifier, 'com.lovenrnb.app')
})

test('Brevo CITY keeps every city a buyer has been tagged with', async () => {
  const { cleanCity, mergeCities, syncBrevoContact } = await import('../../lib/accounts/brevo-contact')
  assert.equal(mergeCities(null, 'Houston'), 'Houston')
  assert.equal(mergeCities('Houston', 'Austin'), 'Houston, Austin')
  assert.equal(mergeCities('Houston, Austin', 'houston'), 'Houston, Austin')
  assert.equal(mergeCities('Houston', null), 'Houston')
  assert.equal(cleanCity('  New Orleans<script> '), 'New Orleansscript')
  assert.equal(cleanCity(''), null)
  const calls: { url: string; body?: string }[] = []
  const fake = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body as string | undefined })
    if (init?.method === 'POST') return new Response(null, { status: 204 })
    return new Response(JSON.stringify({ attributes: { CITY: 'Houston' } }), { status: 200 })
  }) as typeof fetch
  const out = await syncBrevoContact({ email: 'a@b.com', firstName: 'A', lastName: '', phone: null, marketingOptIn: true, city: 'Austin' }, { apiKey: 'k', listId: '3' }, fake)
  assert.equal(out, 'updated')
  assert.equal(JSON.parse(calls.at(-1)!.body!).attributes.CITY, 'Houston, Austin')
  // no city: no lookup, CITY untouched
  calls.length = 0
  await syncBrevoContact({ email: 'a@b.com', firstName: 'A', lastName: '', phone: null, marketingOptIn: true }, { apiKey: 'k', listId: '3' }, fake)
  assert.equal(calls.length, 1)
  assert.equal(JSON.parse(calls[0].body!).attributes.CITY, undefined)
})

test('the older brand setting follows the hosts, so events still list on the right pages', async () => {
  const { legacyBrandForHosts } = await import('../../lib/hosts/label')
  assert.equal(legacyBrandForHosts(['djeze-and-friends']), 'lovenrnb')
  assert.equal(legacyBrandForHosts(['fifty-hospitality']), 'lovenrnb')
  assert.equal(legacyBrandForHosts(['off-the-wall']), 'offthewall')
  assert.equal(legacyBrandForHosts(['djeze-and-friends', 'off-the-wall']), 'offthewall')
  assert.equal(legacyBrandForHosts(['lovenrnb', 'off-the-wall']), 'collab')
  assert.equal(legacyBrandForHosts([]), 'lovenrnb')
})

test('one event, many sites: hosts list it on their own sites, admins can add more', async () => {
  const { eventSites } = await import('../../lib/hosts/label')
  assert.deepEqual(eventSites({ primary: FIFTY, cohosts: [] }), ['fiftyhospitality'])
  assert.deepEqual(eventSites({ primary: FIFTY, cohosts: [] }, ['djeze']), ['fiftyhospitality', 'djeze'])
  assert.deepEqual(eventSites({ primary: DF, cohosts: [OTW] }), ['offthewall', 'djeze'])
  assert.deepEqual(eventSites({ primary: h('lovenrnb', 'LoveNRnB'), cohosts: [] }, ['bogus']), [])
})

test('app: DJEZE & Friends events go in the Bald Kitty Fridays tile', async () => {
  const { brandKeyForEvent } = await import('../../lib/mobile-events')
  const { BRAND_KEYS, brandContent } = await import('../../lib/mobile-brands')
  assert.equal(brandKeyForEvent({ name: 'DJEZE & Friends', slug: 'djeze-friends-jan-8', brand: 'lovenrnb', hostSlugs: ['djeze-and-friends'] }), 'baldkittyfridays')
  assert.equal(brandKeyForEvent({ name: 'Bald Kitty Fridays', slug: 'bkf', brand: 'lovenrnb' }), 'baldkittyfridays')
  assert.equal(brandKeyForEvent({ name: 'The Valentines Experience', slug: 'v', brand: 'lovenrnb', hostSlugs: ['lovenrnb'] }), 'live')
  assert.ok(BRAND_KEYS.includes('baldkittyfridays'))
  assert.equal(brandContent('baldkittyfridays', '').name, 'Bald Kitty Fridays')
})

test('fiftyhospitality.com works with no setting, and a broken setting cannot turn it off', () => {
  const before = process.env.BRAND_DOMAINS
  try {
    for (const value of [undefined, '', '{broken', '{"djeze.com":"/djeze"}']) {
      if (value === undefined) delete process.env.BRAND_DOMAINS
      else process.env.BRAND_DOMAINS = value
      for (const host of ['fiftyhospitality.com', 'www.fiftyhospitality.com']) {
        assert.deepEqual(brandRoute(host, '/', '', brandDomains()), { kind: 'rewrite', path: '/fiftyhospitality', canonical: 'https://fiftyhospitality.com/' })
      }
      assert.equal(brandRoute('www.lovenrnb.com', '/', '', brandDomains()), null)
    }
  } finally {
    if (before === undefined) delete process.env.BRAND_DOMAINS
    else process.env.BRAND_DOMAINS = before
  }
})
