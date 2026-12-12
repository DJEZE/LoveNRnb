import assert from 'node:assert/strict'
import test from 'node:test'
import { syncBuyerToLaylo } from '../../lib/tickets/laylo'

const LAYLO_URL = 'https://laylo.com/api/graphql'
const TOKEN = 'laylo-test-token'
const EMAIL = 'fan@example.com'
const PHONE = '+14155551212'

type Captured = {
  url: string
  method: string
  authorization: string | null
  contentType: string | null
  layloTokenHeader: string | null
  variables: Record<string, unknown>
  query: string
}

function successBody() {
  return Response.json({ data: { subscribeToUser: true } })
}

async function withLaylo(
  env: { token?: string; dropId?: string },
  run: (calls: Captured[]) => Promise<void>,
  respond: () => Response | Promise<Response> = successBody,
) {
  const previousToken = process.env.LAYLO_API_TOKEN
  const previousDrop = process.env.LAYLO_DROP_ID
  const originalFetch = globalThis.fetch
  const originalError = console.error
  const calls: Captured[] = []
  const logs: string[] = []

  if (env.token === undefined) delete process.env.LAYLO_API_TOKEN
  else process.env.LAYLO_API_TOKEN = env.token
  if (env.dropId === undefined) delete process.env.LAYLO_DROP_ID
  else process.env.LAYLO_DROP_ID = env.dropId

  console.error = (...args: unknown[]) => {
    logs.push(args.map((arg) => String(arg)).join(' '))
  }
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers)
    const raw = typeof init?.body === 'string' ? init.body : ''
    const parsed = raw ? JSON.parse(raw) as { query?: string; variables?: Record<string, unknown> } : {}
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      authorization: headers.get('authorization'),
      contentType: headers.get('content-type'),
      layloTokenHeader: headers.get('x-laylo-token'),
      variables: parsed.variables ?? {},
      query: parsed.query ?? '',
    })
    return respond()
  }) as typeof fetch

  try {
    await run(calls)
    const secret = env.token
    if (secret) {
      for (const line of logs) assert.equal(line.includes(secret), false)
      for (const call of calls) {
        assert.equal(call.authorization, `Bearer ${secret}`)
        assert.equal(call.url.includes(secret), false)
        assert.equal(call.query.includes(secret), false)
        assert.equal(JSON.stringify(call.variables).includes(secret), false)
      }
    }
  } finally {
    globalThis.fetch = originalFetch
    console.error = originalError
    if (previousToken === undefined) delete process.env.LAYLO_API_TOKEN
    else process.env.LAYLO_API_TOKEN = previousToken
    if (previousDrop === undefined) delete process.env.LAYLO_DROP_ID
    else process.env.LAYLO_DROP_ID = previousDrop
  }
}

test('phone present sends phoneNumber only', async () => {
  await withLaylo({ token: TOKEN }, async (calls) => {
    const result = await syncBuyerToLaylo({
      email: EMAIL,
      name: 'Ada Lovelace',
      phone: '(415) 555-1212',
      firstName: 'Ada',
      lastName: 'Lovelace',
    })
    assert.deepEqual(result, { ok: true, status: 200 })
    assert.equal(calls.length, 1)
    const call = calls[0]
    assert.equal(call.url, LAYLO_URL)
    assert.equal(call.method, 'POST')
    assert.equal(call.authorization, `Bearer ${TOKEN}`)
    assert.equal(call.contentType, 'application/json')
    assert.equal(call.layloTokenHeader, null)
    assert.match(call.query, /subscribeToUser\(phoneNumber: \$phoneNumber\)/)
    assert.equal(call.query.includes('email'), false)
    assert.equal(call.variables.phoneNumber, PHONE)
    assert.equal('email' in call.variables, false)
    assert.equal('productId' in call.variables, false)
    assert.equal(JSON.stringify(call.variables).includes(EMAIL), false)
  })
})

test('no phone sends email only', async () => {
  await withLaylo({ token: TOKEN }, async (calls) => {
    const result = await syncBuyerToLaylo({
      email: EMAIL,
      name: 'Ada Lovelace',
      phone: null,
    })
    assert.equal(result.ok, true)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].variables.email, EMAIL)
    assert.equal(calls[0].query.includes('phoneNumber'), false)
    assert.equal('phoneNumber' in calls[0].variables, false)
    assert.equal('productId' in calls[0].variables, false)
    assert.equal(JSON.stringify(calls[0].variables).includes('415'), false)
  })
})

test('invalid phone falls back to email only', async () => {
  await withLaylo({ token: TOKEN }, async (calls) => {
    await syncBuyerToLaylo({ email: EMAIL, name: null, phone: '123' })
    assert.equal(calls[0].variables.email, EMAIL)
    assert.equal('phoneNumber' in calls[0].variables, false)
  })
})

test('LAYLO_DROP_ID sends productId and still omits the unused identifier', async () => {
  await withLaylo({ token: TOKEN, dropId: 'drop_abc' }, async (calls) => {
    await syncBuyerToLaylo({ email: EMAIL, name: null, phone: '4155551212' })
    assert.deepEqual(calls[0].variables, { phoneNumber: PHONE, productId: 'drop_abc' })
    assert.match(calls[0].query, /productId: \$productId/)
    assert.equal(calls[0].query.includes('email'), false)
  })

  await withLaylo({ token: TOKEN, dropId: '   ' }, async (calls) => {
    await syncBuyerToLaylo({ email: EMAIL, name: null, phone: null })
    assert.deepEqual(calls[0].variables, { email: EMAIL })
  })
})

test('non-200 HTTP status or GraphQL errors return ok false without throwing', async () => {
  await withLaylo({ token: TOKEN }, async (calls) => {
    const result = await syncBuyerToLaylo({ email: EMAIL, name: null, phone: '4155551212' })
    assert.equal(result.ok, false)
    assert.equal(result.status, 404)
    assert.match(result.error ?? '', /Not found/)
    assert.equal(calls.length, 1)
  }, () => Response.json({ errors: [{ message: 'Not found' }] }, { status: 404 }))

  await withLaylo({ token: TOKEN }, async () => {
    const result = await syncBuyerToLaylo({ email: EMAIL, name: null, phone: null })
    assert.deepEqual(result, {
      ok: false,
      status: 200,
      error: 'Phone is not opted in',
    })
  }, () => Response.json({
    data: { subscribeToUser: true },
    errors: [{ message: 'Phone is not opted in' }],
  }))

  await withLaylo({ token: TOKEN }, async () => {
    const result = await syncBuyerToLaylo({ email: EMAIL, name: null, phone: null })
    assert.deepEqual(result, {
      ok: false,
      status: 200,
      error: 'subscribeToUser did not return true',
    })
  }, () => Response.json({ data: { subscribeToUser: false } }))

  await withLaylo({ token: TOKEN }, async () => {
    const result = await syncBuyerToLaylo({ email: EMAIL, name: null, phone: null })
    assert.equal(result.ok, false)
    assert.equal(result.status, 502)
    assert.equal(result.error, 'HTTP 502')
  }, () => new Response('<html>bad gateway</html>', { status: 502 }))

  await withLaylo({ token: TOKEN }, async () => {
    const result = await syncBuyerToLaylo({ email: EMAIL, name: null, phone: null })
    assert.deepEqual(result, { ok: false, error: 'network down' })
  }, () => {
    throw new Error('network down')
  })
})

test('missing LAYLO_API_TOKEN skips without calling fetch', async () => {
  await withLaylo({}, async (calls) => {
    const result = await syncBuyerToLaylo({ email: EMAIL, name: null, phone: '4155551212' })
    assert.deepEqual(result, { ok: false, skipped: true })
    assert.equal(calls.length, 0)
  }, () => {
    throw new Error('fetch should not be called')
  })
})

test('failure logs include status and the GraphQL message, never the token', async () => {
  const logs: string[] = []
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    logs.push(args.map((arg) => String(arg)).join(' '))
  }
  const previousToken = process.env.LAYLO_API_TOKEN
  const previousDrop = process.env.LAYLO_DROP_ID
  process.env.LAYLO_API_TOKEN = TOKEN
  delete process.env.LAYLO_DROP_ID
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => Response.json({
    errors: [{ message: `nope ${TOKEN}` }],
  }, { status: 404 })) as typeof fetch
  try {
    const failed = await syncBuyerToLaylo({ email: EMAIL, name: null, phone: null })
    assert.equal(failed.ok, false)
    assert.equal(failed.status, 404)
    assert.equal(failed.error, 'nope [redacted]')
    assert.equal(logs.length, 1)
    const logged = JSON.parse(logs[0]) as { msg: string; status: number; error: string }
    assert.equal(logged.msg, 'laylo_sync_failed')
    assert.equal(logged.status, 404)
    assert.equal(logged.error, 'nope [redacted]')
    assert.equal(logs[0].includes(TOKEN), false)

    logs.length = 0
    globalThis.fetch = (async () => {
      throw new Error(`rejected ${TOKEN}`)
    }) as typeof fetch
    const thrown = await syncBuyerToLaylo({ email: EMAIL, name: null, phone: null })
    assert.deepEqual(thrown, { ok: false, error: 'rejected [redacted]' })
    assert.equal(logs[0].includes(TOKEN), false)
    assert.match(logs[0], /laylo_sync_error/)
  } finally {
    globalThis.fetch = originalFetch
    console.error = originalError
    if (previousToken === undefined) delete process.env.LAYLO_API_TOKEN
    else process.env.LAYLO_API_TOKEN = previousToken
    if (previousDrop === undefined) delete process.env.LAYLO_DROP_ID
    else process.env.LAYLO_DROP_ID = previousDrop
  }
})
