import './env'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import type { BrandDoc } from '../../lib/brand-doc'
import type { ContentItem } from '../../lib/content/kinds'
import { getPrisma } from '../../lib/tickets/db'
import type { PublicEvent } from '../../lib/tickets/catalog'
import { calendarMonths } from '../../lib/calendar'
import { FHG_BRANDS } from '../../lib/fhg/brands'
import { calendarList, selectEvents, type FridaySummary } from '../../lib/fhg/events'
import { buildLibrary, findVideo, homepagePhotos, interleave, leadVideo, photosOf, publicLibrary, videoCollections, youtubeId, type AlbumRow, type MediaRow, type Sources } from '../../lib/fhg/library'
import { DEFAULT_SETTINGS, loadSettingsFresh, sanitizeSettings, saveSettings, SETTINGS_KEY, siteBrands } from '../../lib/fhg/settings'
import { HOMEPAGE_PHOTOS, STATIC_ALBUMS } from '../../lib/fhg/static-media'
import { insertInquiry, listInquiries, updateInquiry } from '../../lib/fhg/store'
import { listsFor, pushSubscriber, retrySubscribers, saveSubscriber, syncSubscriber, type Subscriber } from '../../lib/fhg/subscribers'
import { updateMediaAction } from '../../lib/fhg/admin-actions'

const none: Sources = { docs: {}, content: [], cq: [], cqFallback: [], otwVideos: [], rows: [], albumRows: [], events: new Map() }
const row = (r: Partial<MediaRow> & { key: string }): MediaRow => ({ source: 'override', kind: 'photo', url: null, youtube_id: null, thumb_url: null, title: null, description: null, alt: null, brands: null, albums: null, category: null, city: null, venue: null, taken_on: null, photographer: null, is_short: false, hidden: false, published: true, featured: null, homepage: null, sort_order: null, ...r })
const albumRow = (r: Partial<AlbumRow> & { slug: string }): AlbumRow => ({ title: null, brand: null, description: null, cover_url: null, event_id: null, event_date: null, venue: null, city: null, photographer: null, downloads: false, hidden: false, featured: false, sort_order: null, ...r })
const content = (c: Partial<ContentItem>): ContentItem => ({ id: 'c1', sites: ['offthewall'], kind: 'gallery', title: 'Summer Night', summary: null, body: null, imageUrls: [], videoUrl: null, linkUrl: null, eventId: null, published: true, publishedAt: null, sortOrder: 0, ...c })

test('photos come from the brand pages, once each, and every file exists', () => {
  const lib = buildLibrary(none)
  const photos = photosOf(lib.items)
  assert.equal(new Set(photos.map((p) => p.key)).size, photos.length)
  for (const p of photos) assert.ok(fs.existsSync(`public${p.src}`), p.src!)
  for (const a of STATIC_ALBUMS) assert.ok(lib.albums.find((x) => x.slug === a.slug)!.count > 0)
  // The same picture on two OFFTHEWALL albums is one photo.
  const doc = { blocks: [{ id: 'recap-past-events', title: 'Past Events', images: [{ src: '/images/offthewall/past-events/img-03.jpg' }] }] } as unknown as BrandDoc
  const two = buildLibrary({ ...none, docs: { offthewall: doc } })
  assert.equal(two.items.filter((i) => i.src === '/images/offthewall/past-events/img-03.jpg').length, 1)
  for (const s of HOMEPAGE_PHOTOS) assert.ok(fs.existsSync(`public${s}`), s)
})

test('Close Quarterz flyers are never photography, whichever way they come in', () => {
  const flyer = '/images/closequarterz/upcoming/any.jpg'
  const lib = buildLibrary({ ...none, content: [content({ sites: ['closequarterz'], imageUrls: [flyer, `https://www.lovenrnb.com${flyer}`] })] })
  assert.ok(!lib.items.some((i) => i.src?.includes('closequarterz/upcoming')))
  assert.ok(!JSON.stringify([DEFAULT_SETTINGS, FHG_BRANDS]).includes('closequarterz/upcoming'))
})

test('new brand media appears on its own; drafts, press and announcements do not', () => {
  const x = 'https://a.public.blob.vercel-storage.com/new.jpg'
  const on = buildLibrary({ ...none, content: [content({ imageUrls: [x], videoUrl: 'https://youtu.be/abcdefghijk' })] })
  assert.ok(on.items.some((i) => i.src === x && i.brands.includes('offthewall')))
  assert.ok(on.items.some((i) => i.youtubeId === 'abcdefghijk'))
  assert.ok(!buildLibrary({ ...none, content: [content({ published: false, imageUrls: [x] })] }).items.some((i) => i.src === x))
  for (const kind of ['press', 'announcement', 'article'] as const) assert.ok(!buildLibrary({ ...none, content: [content({ kind, imageUrls: [x], videoUrl: 'https://youtu.be/abcdefghijk' })] }).items.some((i) => i.src === x || i.youtubeId === 'abcdefghijk'), kind)
})

test('hiding works per photo, album and brand, and visitors never receive hidden items', () => {
  const lib = buildLibrary(none)
  const p = photosOf(lib.items)[0], album = lib.albums[0]
  assert.ok(!publicLibrary(buildLibrary({ ...none, rows: [row({ key: p.key, hidden: true })] })).items.some((i) => i.key === p.key))
  const noAlbum = publicLibrary(buildLibrary({ ...none, albumRows: [albumRow({ slug: album.slug, hidden: true })] }))
  assert.ok(!noAlbum.albums.some((a) => a.slug === album.slug) && !noAlbum.items.some((i) => i.albums.includes(album.slug)))
  assert.equal(photosOf(publicLibrary(lib, ['offthewall']).items, { brand: 'offthewall' }).length, 0)
  // Unpublished additions stay out even for the admin list, and hide wins over feature.
  assert.ok(!buildLibrary({ ...none, rows: [row({ key: 'https://x/y.jpg', url: 'https://x/y.jpg', source: 'manual', brands: ['lovenrnb'], published: false })] }).items.some((i) => i.key === 'https://x/y.jpg'))
})

test('admin edits, featured picks, order and the homepage set', () => {
  const base = buildLibrary(none), [a, b] = photosOf(base.items)
  const lib = buildLibrary({ ...none, rows: [row({ key: b.key, homepage: true, sort_order: -5, photographer: 'A. Person', albums: [] })] })
  assert.equal(lib.items[0].key, b.key)
  assert.equal(homepagePhotos(lib.items, [a.key], 5)[0].key, b.key)
  assert.equal(homepagePhotos(lib.items, [a.key], 5)[1].key, a.key)
  assert.equal(new Set(homepagePhotos(lib.items, HOMEPAGE_PHOTOS, 14).map((p) => p.key)).size, 14)
  assert.equal(interleave(photosOf(base.items)).length, photosOf(base.items).length)
})

test('YouTube links, collections and lead video', () => {
  for (const u of ['https://youtu.be/abcdefghijk?t=3', 'https://www.youtube.com/watch?v=abcdefghijk&list=x', 'https://m.youtube.com/shorts/abcdefghijk', 'abcdefghijk']) assert.equal(youtubeId(u), 'abcdefghijk')
  assert.equal(youtubeId('https://evil.example/watch?v=abcdefghijk'), null)
  const v = (id: string, publishedAt: string, isShort = false, category = 'artist_session') => ({ youtubeId: id, title: `V ${id}`, description: null, publishedAt, isShort, category, artistName: null, isFeatured: false, thumbnailUrl: null })
  const lib = buildLibrary({ ...none, cq: [v('aaaaaaaaaaa', '2026-01-01T00:00:00Z'), v('bbbbbbbbbbb', '2026-05-01T00:00:00Z', false, 'dj_session'), v('ccccccccccc', '2026-06-01T00:00:00Z', true)], cqFallback: ['ddddddddddd'], otwVideos: [{ id: 'eeeeeeeeeee', title: 'Recap' }] })
  assert.equal(leadVideo(lib.items)!.youtubeId, 'bbbbbbbbbbb')
  assert.ok(!lib.items.some((i) => i.youtubeId === 'ddddddddddd'))
  const rows = Object.fromEntries(videoCollections(lib.items, FHG_BRANDS).map((r) => [r.key, r.videos.length]))
  assert.equal(rows.closequarterz, 3); assert.equal(rows['dj-sets'], 1); assert.equal(rows.offthewall, 1); assert.equal(rows['festival-recaps'], undefined)
  assert.equal(findVideo(lib.items, 'old-title-bbbbbbbbbbb')!.youtubeId, 'bbbbbbbbbbb')
  assert.equal(findVideo(lib.items, 'nope'), null)
})

test('events: brand labels, hidden events, and weekly Fridays never flood the list', () => {
  const now = new Date('2026-12-01T00:00:00Z')
  const host = (slug: string, name: string) => ({ primary: { id: slug, slug, name, logoUrl: null, websiteUrl: null }, cohosts: [] })
  const ev = (o: Partial<PublicEvent>): PublicEvent => ({ id: 'e', slug: 'e', name: 'Event', agePolicy: '21+', heroImageUrl: null, isSample: false, salesMode: 'onsale', startsAt: '2026-12-20T04:00:00Z', endsAt: null, venue: { name: 'V', address: 'A', city: 'Houston', state: 'TX', postalCode: '', timezone: 'America/Chicago' }, tiers: [], groups: [], brand: 'lovenrnb', hosts: { primary: null, cohosts: [] }, ...o }) as unknown as PublicEvent
  const list = [
    ev({ id: 'b', slug: 'b', startsAt: '2027-01-02T04:00:00Z', hosts: host('djeze-and-friends', 'DJEZE & Friends') as never }), ev({ id: 'a', slug: 'a' }), ev({ id: 'old', slug: 'old', startsAt: '2026-11-01T04:00:00Z' }), ev({ id: 's', slug: 's', isSample: true }),
    ...[1, 2, 3].map((n) => ev({ id: `f${n}`, slug: `fiftyfridays-2027-01-0${n}`, hosts: host('fifty-hospitality', 'Fifty Hospitality') as never })),
  ]
  const out = selectEvents(list, DEFAULT_SETTINGS, now)
  assert.deepEqual(out.map((e) => e.id), ['a', 'b'])
  assert.deepEqual(out[1].owners, ['djeze-and-friends']); assert.equal(out[1].hostedBy, 'Hosted by DJEZE & Friends')
  assert.equal(selectEvents([ev({ hosts: host('off-the-wall', 'Off The Wall') as never })], DEFAULT_SETTINGS, now)[0].hostedBy, 'Hosted by OFFTHEWALL')
  // A free ticket reads RSVP, except on DJEZE & Friends nights.
  const free = { tiers: [{ onSale: true, visibility: 'public', priceCents: 0, faceValueCents: 0, reason: null }] as never }
  const cta = (o: Partial<PublicEvent>) => selectEvents([ev({ ...free, ...o })], DEFAULT_SETTINGS, now)[0].cta
  assert.equal(cta({}), 'RSVP'); assert.equal(cta({ hosts: host('djeze-and-friends', 'DJEZE & Friends') as never }), 'Get Tickets')
  assert.equal(out[0].day, 'Sat, Dec 19')
  assert.match(out[0].href, /\/e\/a\?utm_source=fiftyhospitality/)
  assert.deepEqual(selectEvents(list, sanitizeSettings({ events: { hidden: ['a'], featured: [] } }), now).map((e) => e.id), ['b'])
  assert.deepEqual(selectEvents(list, sanitizeSettings({ brands: { 'djeze-and-friends': { hidden: true } } }), now).map((e) => e.id), ['a'])
  // The calendar lists the same dates as lovenrnb.com/calendar, with announced nights, and Fridays once.
  const fridays = { live: true, next: { date: '2027-01-22', label: '', short: 'Jan 22' }, dates: [], href: 'https://fiftyhospitality.com/fiftyfridays', venue: 'Supreme', city: 'Houston', age: '' } as FridaySummary
  const months = calendarList(list, DEFAULT_SETTINGS, fridays, now)
  assert.deepEqual(months.map((m) => m.label).slice(0, 3), ['December 2026', 'January 2027', 'February 2027'])
  assert.deepEqual(months[0].rows.map((r) => r.key), ['a']); assert.deepEqual(months[1].rows.map((r) => r.key), ['b', 'fridays'])
  const theirs = calendarMonths(list.filter((e) => !e.slug.startsWith('fiftyfridays-')), now).flatMap((m) => m.rows.map((r) => r.slug))
  assert.deepEqual(months.flatMap((m) => m.rows.map((r) => r.key)).filter((k) => k !== 'fridays'), theirs)
  assert.ok(months.flatMap((m) => m.rows).some((r) => r.external && r.cta === 'Early Access'))
  const announced = (hidden: string) => calendarList(list, sanitizeSettings({ brands: { [hidden]: { hidden: true } } }), null, now).flatMap((m) => m.rows).filter((r) => r.external).map((r) => r.title)
  assert.ok(announced('lovenrnb').every((t) => t === 'DJEZE & Friends')); assert.ok(!announced('djeze-and-friends').includes('DJEZE & Friends'))
})

test('settings: defaults, bad input dropped, brand order and visibility', () => {
  assert.deepEqual(sanitizeSettings(null), sanitizeSettings(DEFAULT_SETTINGS))
  const s = sanitizeSettings({ hero: { slides: ['javascript:alert(1)'], videoUrl: 'http://x/y.mp4' }, brandOrder: ['closequarterz', 'bogus'], brands: { offthewall: { hidden: true } }, partnerships: { deckUrl: 'javascript:x' }, stats: [{ value: '', label: 'x' }] })
  assert.deepEqual(s.hero.slides, DEFAULT_SETTINGS.hero.slides); assert.equal(s.partnerships.deckUrl, null); assert.deepEqual(s.stats, DEFAULT_SETTINGS.stats)
  assert.deepEqual(siteBrands(s).map((b) => b.slug), ['closequarterz', 'lovenrnb', 'djeze-and-friends', 'fifty-fridays'])
  assert.equal(FHG_BRANDS.length, 5)
  assert.ok(!/promoter/i.test(JSON.stringify(DEFAULT_SETTINGS)))
})

const person: Subscriber = { email: 'fhg@example.com', first_name: 'Sam', phone: '7135550100', city: 'Houston', brands: ['offthewall'], email_consent: true, sms_consent: false }
const env = { BREVO_API_KEY: 'k', BREVO_LIST_ID: '1', BREVO_LIST_ID_OFFTHEWALL: '2', LAYLO_DROP_ID_FIFTYFRIDAYS: 'ff' }
test('newsletter: only the picked brands and channels, and unsubscribes are respected', async () => {
  assert.deepEqual(listsFor(['offthewall', 'closequarterz'], env), { ids: [2], missing: ['Close Quarterz'] })
  const calls: { url: string; body: { listIds?: number[]; attributes?: Record<string, unknown> } | null }[] = [], drops: unknown[] = []
  const http = (contact: object | null) => (async (url: string, o?: RequestInit) => { calls.push({ url, body: o?.body ? JSON.parse(String(o.body)) : null }); return new Response(JSON.stringify(contact ?? {}), { status: o?.method === 'POST' ? 201 : contact ? 200 : 404 }) }) as unknown as typeof fetch
  const laylo = (async (_: unknown, drop?: string) => { drops.push(drop); return { ok: true } }) as never
  assert.equal((await pushSubscriber(person, env, http(null), laylo)).ok, true)
  assert.deepEqual(calls[1].body!.listIds, [2]); assert.equal(calls[1].body!.attributes!.SMS, undefined); assert.equal(drops.length, 0)
  calls.length = 0
  await pushSubscriber(person, env, http({ emailBlacklisted: true }), laylo)
  assert.equal(calls.length, 1)
  calls.length = 0
  const sms = await pushSubscriber({ ...person, brands: ['fifty-fridays', 'offthewall'], email_consent: false, sms_consent: true }, env, http(null), laylo)
  assert.equal(calls.length, 0); assert.deepEqual(drops, ['ff']); assert.match(sms.note!, /OFFTHEWALL/)
})

test('newsletter: a retry repeats each sign-up as it was made and never mixes consent', async () => {
  await getPrisma().$executeRaw`DELETE FROM fhg_subscribers`
  await saveSubscriber(person)
  await syncSubscriber(person.email, async () => ({ ok: false, note: 'down' }))
  await saveSubscriber({ ...person, brands: ['fifty-fridays'], email_consent: false, sms_consent: true })
  const sent: Subscriber[] = []
  await syncSubscriber(person.email, async (s) => { sent.push(s); return { ok: true, note: null } })
  assert.deepEqual(sent.map((s) => [s.brands, s.email_consent, s.sms_consent]), [[['offthewall'], true, false], [['fifty-fridays'], false, true]])
  const [r] = await getPrisma().$queryRaw<{ sync_status: string; pending: unknown[] }[]>`SELECT sync_status, pending FROM fhg_subscribers`
  assert.equal(r.sync_status, 'done'); assert.equal(r.pending.length, 0)
  assert.equal(await retrySubscribers(), 0)
})

test('inquiries are saved, tracked, and never become subscribers', async () => {
  const before = await getPrisma().$queryRaw<{ n: number }[]>`SELECT count(*)::int n FROM fhg_subscribers`
  const id = await insertInquiry({ kind: 'partnership', name: 'Ann', email: 'ann@example.com', message: 'Hi', company: 'Co', job_title: null, phone: null, website: null, partnership_type: 'Sponsorship', brand: 'offthewall', budget: null, city: null, timeline: null })
  await updateInquiry(id, 'proposal_sent', 'sent it')
  const q = (await listInquiries('partnership')).find((x) => x.id === id)!
  assert.equal(q.status, 'proposal_sent'); assert.equal(q.notes, 'sent it')
  assert.ok(!(await listInquiries('contact')).some((x) => x.id === id))
  assert.deepEqual(await getPrisma().$queryRaw`SELECT count(*)::int n FROM fhg_subscribers`, before)
})

test('admin changes refuse anyone without an admin sign-in', async () => {
  // Outside a request there is no cookie at all, so nothing can be written.
  await assert.rejects(() => updateMediaAction([{ key: '/x.jpg', kind: 'photo' }], { hidden: true }))
  assert.equal((await getPrisma().$queryRaw<{ n: number }[]>`SELECT count(*)::int n FROM fhg_media`)[0].n, 0)
  const src = fs.readFileSync('lib/fhg/admin-actions.ts', 'utf8')
  for (const [, body] of src.matchAll(/^export async function \w+Action\([^]*?\{\n?([^]*?)^\}/gm)) assert.match(body, /return run\(|return saveSettingsAction\(/)
  assert.match(fs.readFileSync('app/admin/content/fifty-hospitality/[[...tab]]/page.tsx', 'utf8'), /await requireAdminPage\(\)/)
})

test('videos use their real YouTube titles and the CARRO live session leads until an admin picks another', async () => {
  const { youtubeTitles } = await import('../../lib/fhg/youtube-titles')
  const http = (async (u: string) => { if (u.includes('badbadbadba')) throw new Error('down'); return new Response(JSON.stringify({ title: 'CARRO | Live at Close Quarterz' })) }) as unknown as typeof fetch
  const titles = await youtubeTitles(['carrocarro1', 'badbadbadba'], http)
  assert.deepEqual(titles, { carrocarro1: 'CARRO | Live at Close Quarterz' })
  const cq = (id: string, title: string, featured = false) => ({ youtubeId: id, title, description: null, publishedAt: '2026-12-01T00:00:00Z', isShort: false, category: null, artistName: null, isFeatured: featured, thumbnailUrl: null })
  const src: Sources = { ...none, cq: [cq('otherother1', 'Someone Else', true), { ...cq('carrocarro1', 'Session'), unreviewed: true }], titles }
  assert.equal(leadVideo(buildLibrary(src).items)?.title, 'CARRO | Live at Close Quarterz')
  assert.equal(leadVideo(buildLibrary({ ...src, titles: {} }).items)?.title, 'Someone Else')
  const only = buildLibrary({ ...none, cq: [{ ...cq('carrocarro1', 'CARRO Live'), unreviewed: true }], cqFallback: ['ddddddddddd'] })
  assert.ok(only.items.some((i) => i.youtubeId === 'ddddddddddd'))
  const row = { key: 'yt:otherother1', source: 'override', kind: 'video', featured: true, hidden: false, published: true, brands: null, albums: null } as unknown as MediaRow
  assert.equal(leadVideo(buildLibrary({ ...src, rows: [row] }).items)?.title, 'Someone Else')
})

test('settings: an older save gets the TikTok link, and removing it in admin sticks', async () => {
  const db = getPrisma(), where = { brandKey: SETTINGS_KEY }, before = await db.brandContent.findUnique({ where })
  const [ig, tiktok] = DEFAULT_SETTINGS.socials
  try {
    const data = { socials: [ig] }
    await db.brandContent.upsert({ where, create: { brandKey: SETTINGS_KEY, data }, update: { data } })
    const now = await loadSettingsFresh()
    assert.deepEqual(now.socials, [ig, tiktok])
    await saveSettings(sanitizeSettings({ ...now, socials: [ig] }))
    assert.deepEqual((await loadSettingsFresh()).socials, [ig])
  } finally {
    if (before) await db.brandContent.update({ where, data: { data: before.data as object } })
    else await db.brandContent.deleteMany({ where })
  }
})
