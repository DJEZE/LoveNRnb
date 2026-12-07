import assert from 'node:assert/strict'
import test from 'node:test'
import {
  STALE_BUILD_RELOAD_WINDOW_MS,
  claimStaleBuildReload,
  isStaleBuildError,
  recoverStaleBuild,
  shouldReloadStaleBuild,
  staleBuildReloadKey,
  type StaleReloadStorage,
} from '../lib/stale-build'

function memoryStorage(): StaleReloadStorage & { values: Map<string, string> } {
  const values = new Map<string, string>()
  return {
    values,
    getItem(key) {
      return values.has(key) ? values.get(key)! : null
    },
    setItem(key, value) {
      values.set(key, value)
    },
  }
}

test('isStaleBuildError matches stale chunk and dynamic import failures', () => {
  const chunk = new Error('Loading chunk 42 failed.')
  chunk.name = 'ChunkLoadError'
  assert.equal(isStaleBuildError(chunk), true)
  assert.equal(isStaleBuildError(Object.assign(new Error('missing'), { name: 'ChunkLoadError' })), true)
  assert.equal(isStaleBuildError(new Error('Loading chunk 7 failed')), true)
  assert.equal(
    isStaleBuildError(new Error('Loading chunk 9483 failed.\n(error: https://lovenrnb.com/_next/static/chunks/9483.js)')),
    true,
  )
  assert.equal(
    isStaleBuildError(new TypeError('Failed to fetch dynamically imported module: https://lovenrnb.com/_next/static/chunks/app/page.js')),
    true,
  )
  assert.equal(isStaleBuildError(new TypeError('Importing a module script failed.')), true)
  assert.equal(
    isStaleBuildError(new Error('wrapped', { cause: new TypeError('Importing a module script failed.') })),
    true,
  )
})

test('isStaleBuildError ignores unrelated errors', () => {
  assert.equal(isStaleBuildError(new Error('Something went wrong')), false)
  assert.equal(isStaleBuildError(new TypeError('Failed to fetch')), false)
  assert.equal(isStaleBuildError(new Error('Could not reach checkout. Try again.')), false)
  assert.equal(isStaleBuildError(new Error('Loading chunk failed')), false)
  assert.equal(isStaleBuildError('Failed to fetch'), false)
  assert.equal(isStaleBuildError(null), false)
  assert.equal(isStaleBuildError(undefined), false)
})

test('stale reload is claimed once per path until the timestamp window passes', () => {
  const storage = memoryStorage()
  const path = '/events/friday'
  const t0 = 1_700_000_000_000
  const key = staleBuildReloadKey(path)

  assert.equal(staleBuildReloadKey('/events/friday'), 'lovenrnb:stale-reload:v1:/events/friday')
  assert.equal(claimStaleBuildReload(storage, path, t0), true)
  assert.equal(storage.values.get(key), String(t0))
  assert.equal(claimStaleBuildReload(storage, path, t0 + 1_000), false)
  assert.equal(storage.values.get(key), String(t0))
  assert.equal(shouldReloadStaleBuild(String(t0), t0 + STALE_BUILD_RELOAD_WINDOW_MS - 1), false)
  assert.equal(claimStaleBuildReload(storage, path, t0 + STALE_BUILD_RELOAD_WINDOW_MS), true)
  assert.equal(storage.values.get(key), String(t0 + STALE_BUILD_RELOAD_WINDOW_MS))
})

test('a stale reload on one path does not block another path', () => {
  const storage = memoryStorage()
  const now = 1_700_000_000_000
  assert.equal(claimStaleBuildReload(storage, '/events/friday', now), true)
  assert.equal(claimStaleBuildReload(storage, '/shop', now), true)
  assert.equal(claimStaleBuildReload(storage, '/shop', now + 1), false)
})

test('recovery reloads a stale chunk once and keeps the screen for anything else', () => {
  const storage = memoryStorage()
  const now = 1_700_000_000_000
  const stale = new TypeError('Failed to fetch dynamically imported module: https://lovenrnb.com/_next/static/chunks/app/page.js')
  const other = new Error('Please try refreshing the page.')

  assert.equal(recoverStaleBuild(other, storage, '/events/friday', now), 'show')
  assert.equal(storage.values.size, 0)
  assert.equal(recoverStaleBuild(stale, storage, '/events/friday', now), 'reload')
  assert.equal(recoverStaleBuild(stale, storage, '/events/friday', now + 1), 'show')
  assert.equal(recoverStaleBuild(new TypeError('Importing a module script failed.'), storage, '/account', now), 'reload')
})

test('storage failures do not claim a reload', () => {
  const broken: StaleReloadStorage = {
    getItem() {
      throw new Error('sessionStorage blocked')
    },
    setItem() {
      throw new Error('sessionStorage blocked')
    },
  }
  assert.equal(claimStaleBuildReload(broken, '/', 1), false)

  const writeFails: StaleReloadStorage = {
    getItem() {
      return null
    },
    setItem() {
      throw new Error('quota')
    },
  }
  assert.equal(claimStaleBuildReload(writeFails, '/', 1), false)
  assert.equal(shouldReloadStaleBuild('not-a-timestamp', 1), false)
  assert.equal(shouldReloadStaleBuild(null, 1), true)
})
