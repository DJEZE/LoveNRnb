import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { GET as cronSync } from '../../app/api/cron/cq-sync/route'
import { safeAdminNext } from '../../lib/admin/next-path'
import { bearerAuthorized, secretsMatch } from '../../lib/security/compare'
import { clientIp } from '../../lib/tickets/rate-limit'
import { detectRasterImage } from '../../lib/uploads/raster'
import nextConfig from '../../next.config.mjs'

test('bearer auth refuses an unset secret and compares the rest in constant time', () => {
  assert.equal(bearerAuthorized(null, undefined), false)
  assert.equal(bearerAuthorized('Bearer anything', ''), false)
  assert.equal(bearerAuthorized('Bearer anything', '   '), false)
  assert.equal(bearerAuthorized(null, 'cron-secret'), false)
  assert.equal(bearerAuthorized('Bearer wrong', 'cron-secret'), false)
  assert.equal(bearerAuthorized('Bearer cron-secret', 'cron-secret'), true)
  assert.equal(bearerAuthorized('bearer cron-secret', 'cron-secret'), false)
  assert.equal(secretsMatch('same', 'same'), true)
  assert.equal(secretsMatch('short', 'much-longer-secret'), false)
})

test('the cron route stays closed when CRON_SECRET is missing or wrong', async () => {
  const previous = process.env.CRON_SECRET
  delete process.env.CRON_SECRET
  const missing = await cronSync(new NextRequest('http://127.0.0.1:3000/api/cron/cq-sync'))
  assert.equal(missing.status, 401)
  process.env.CRON_SECRET = 'cron-secret'
  const wrong = await cronSync(new NextRequest('http://127.0.0.1:3000/api/cron/cq-sync', {
    headers: { authorization: 'Bearer nope' },
  }))
  assert.equal(wrong.status, 401)
  const body = await wrong.json() as { error: string }
  assert.equal(body.error, 'Unauthorized')
  assert.equal(JSON.stringify(body).includes('cron-secret'), false)
  if (previous === undefined) delete process.env.CRON_SECRET
  else process.env.CRON_SECRET = previous
})

test('client IP prefers the platform address over a caller-supplied forwarded list', () => {
  assert.equal(clientIp('1.2.3.4, 9.9.9.9', '8.8.8.8'), '8.8.8.8')
  assert.equal(clientIp('1.2.3.4', null), '1.2.3.4')
  assert.equal(clientIp(null, null), 'unknown')
})

test('admin login only continues to an admin path', () => {
  assert.equal(safeAdminNext(null), '/admin/events')
  assert.equal(safeAdminNext('/admin/events/abc'), '/admin/events/abc')
  assert.equal(safeAdminNext('https://evil.example/admin'), '/admin/events')
  assert.equal(safeAdminNext('//evil.example'), '/admin/events')
  assert.equal(safeAdminNext('/admin/../account'), '/admin/events')
  assert.equal(safeAdminNext('/\\evil.example'), '/admin/events')
})

test('raster detection accepts photo bytes and rejects active content', () => {
  assert.equal(detectRasterImage(Uint8Array.from([0xff, 0xd8, 0xff, 0x00])), 'jpeg')
  assert.equal(detectRasterImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png')
  const webp = new Uint8Array(12)
  webp.set([0x52, 0x49, 0x46, 0x46], 0)
  webp.set([0x57, 0x45, 0x42, 0x50], 8)
  assert.equal(detectRasterImage(webp), 'webp')
  assert.equal(detectRasterImage(new TextEncoder().encode('GIF89a')), 'gif')
  assert.equal(detectRasterImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null)
  assert.equal(detectRasterImage(new TextEncoder().encode('<!doctype html><script>alert(1)</script>')), null)
})

test('security headers are report-only for CSP and still allow payment', async () => {
  const groups = await nextConfig.headers()
  const site = groups.find((group: { source: string }) => group.source === '/:path*')
  assert.ok(site)
  const headers = Object.fromEntries(site.headers.map((header: { key: string; value: string }) => [header.key, header.value]))
  assert.match(headers['Content-Security-Policy-Report-Only'], /https:\/\/js\.stripe\.com/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /https:\/\/\*\.clerk\.com/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /open\.spotify\.com/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /youtube\.com/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /blob\.vercel-storage\.com/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /frame-ancestors 'none'/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /script-src[^;]*'self'/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /script-src[^;]*https:\/\/va\.vercel-scripts\.com/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /connect-src[^;]*'self'/)
  assert.match(headers['Content-Security-Policy-Report-Only'], /https:\/\/vitals\.vercel-insights\.com/)
  assert.equal(headers['Content-Security-Policy'], undefined)
  assert.match(headers['Strict-Transport-Security'], /max-age=/)
  assert.equal(headers['X-Content-Type-Options'], 'nosniff')
  assert.equal(headers['X-Frame-Options'], 'DENY')
  assert.match(headers['Referrer-Policy'], /strict-origin-when-cross-origin/)
  assert.match(headers['Permissions-Policy'], /payment=\(self/)
  assert.match(headers['Permissions-Policy'], /camera=\(self\)/)
})
