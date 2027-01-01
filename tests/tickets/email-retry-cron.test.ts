import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { GET } from '../../app/api/cron/retry-ticket-emails/route'
import { runTicketEmailRetry } from '../../lib/tickets/email-retry-cron'

const SECRET = 'cron-secret-for-tests'

function withSecret(value: string | undefined, run: () => Promise<void>) {
  return async () => {
    const before = process.env.CRON_SECRET
    if (value === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = value
    try { await run() } finally {
      if (before === undefined) delete process.env.CRON_SECRET
      else process.env.CRON_SECRET = before
    }
  }
}

test('a missing or wrong CRON_SECRET is refused and nothing is retried', withSecret(SECRET, async () => {
  let calls = 0
  const retry = async () => { calls += 1; return [] }
  for (const header of [null, '', SECRET, 'Bearer wrong', 'Bearer ']) assert.equal((await runTicketEmailRetry(header, retry)).status, 401)
  assert.equal(calls, 0)
  const url = 'https://x.test/api/cron/retry-ticket-emails'
  assert.equal((await GET(new NextRequest(url))).status, 401)
  assert.equal((await GET(new NextRequest(url, { headers: { authorization: 'Bearer wrong' } }))).status, 401)
}))

test('with no CRON_SECRET set on the server, every call is refused', withSecret(undefined, async () => {
  assert.equal((await runTicketEmailRetry('Bearer ', async () => assert.fail('must not run'))).status, 401)
}))

test('an authorized call runs the retry once and returns only counts', withSecret(SECRET, async () => {
  let calls = 0
  const res = await runTicketEmailRetry(`Bearer ${SECRET}`, async () => {
    calls += 1
    return [{ id: 'a', action: 'sent' }, { id: 'b', action: 'failed', error: 'guest@example.com bounced' }, { id: 'c', action: 'skip' }]
  })
  assert.equal(calls, 1)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { ok: true, due: 3, sent: 1, failed: 1, skipped: 1 })
}))

test('a crash answers 500 and never logs the buyer', withSecret(SECRET, async () => {
  const lines: string[] = []
  const real = console.error
  console.error = (line: string) => { lines.push(line) }
  try {
    assert.equal((await runTicketEmailRetry(`Bearer ${SECRET}`, async () => { throw new Error('guest@example.com') })).status, 500)
  } finally { console.error = real }
  assert.equal(lines.length, 1)
  assert.ok(!lines[0].includes('guest@example.com'))
}))

test('the schedule adds the retry and leaves the other jobs alone', () => {
  const { crons } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../vercel.json'), 'utf8'))
  assert.deepEqual(crons, [
    { path: '/api/cron/cq-sync', schedule: '0 6 * * *' },
    { path: '/api/cron/fiftyfridays', schedule: '0 13 * * *' },
    { path: '/api/cron/retry-ticket-emails', schedule: '*/5 * * * *' },
    { path: '/api/cron/release-tickets', schedule: '*/5 * * * *' },
    { path: '/api/cron/fifty-sync', schedule: '30 6 * * *' },
  ])
})
