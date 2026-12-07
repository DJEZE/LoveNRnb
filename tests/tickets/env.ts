import crypto from 'node:crypto'

const fallback = 'postgresql://lovenrnb:lovenrnb@127.0.0.1:5432/lovenrnb_test'
const configured = process.env.TICKET_TEST_DATABASE_URL || fallback
if (!/localhost|127\.0\.0\.1/.test(configured)) {
  throw new Error('Ticket tests refuse a non-local database URL.')
}
process.env.DATABASE_URL = configured
process.env.DIRECT_URL = configured
process.env.STRIPE_SECRET_KEY ||= 'sk_test_ticket_tests'
process.env.STRIPE_TICKETS_WEBHOOK_SECRET ||= 'whsec_ticket_tests'
process.env.NEXT_PUBLIC_SITE_URL ||= 'http://127.0.0.1:3000'
process.env.TICKET_SIGNING_KEY_ID ||= 'k1'

// node:test has no Next request store. unstable_cache refuses to run without one.
const cacheGlobal = globalThis as typeof globalThis & {
  __incrementalCache?: {
    isOnDemandRevalidate: boolean
    generateSimpleCacheKey: (key: string) => Promise<string>
    get: () => Promise<null>
    set: () => Promise<void>
  }
}
cacheGlobal.__incrementalCache ??= {
  isOnDemandRevalidate: false,
  async generateSimpleCacheKey(key: string) {
    return key
  },
  async get() {
    return null
  },
  async set() {},
}

if (!process.env.TICKET_SIGNING_PRIVATE_KEY || !process.env.TICKET_SIGNING_PUBLIC_KEYS) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  process.env.TICKET_SIGNING_PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  process.env.TICKET_SIGNING_PUBLIC_KEYS = JSON.stringify({
    k1: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  })
}
