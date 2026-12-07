/** How long a recorded reload suppresses another one for the same path. */
export const STALE_BUILD_RELOAD_WINDOW_MS = 60_000

const STALE_CHUNK_MESSAGE =
  /Loading chunk \S+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i

export type StaleReloadStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

type ErrorParts = { name: string; message: string }

function errorParts(err: unknown): ErrorParts | null {
  if (typeof err === 'string') return { name: '', message: err }
  if (!err || typeof err !== 'object') return null
  const record = err as { name?: unknown; message?: unknown }
  return {
    name: typeof record.name === 'string' ? record.name : '',
    message: typeof record.message === 'string' ? record.message : '',
  }
}

function matchesStaleBuild(err: unknown): boolean {
  const parts = errorParts(err)
  if (!parts) return false
  if (parts.name === 'ChunkLoadError') return true
  return STALE_CHUNK_MESSAGE.test(parts.message)
}

function causeOf(err: unknown): unknown {
  if (!err || typeof err !== 'object' || !('cause' in err)) return undefined
  const cause = (err as { cause?: unknown }).cause
  return cause === err ? undefined : cause
}

/** True when a client navigation asked for a JS chunk from a build that is gone. */
export function isStaleBuildError(err: unknown): boolean {
  return matchesStaleBuild(err) || matchesStaleBuild(causeOf(err))
}

export function staleBuildReloadKey(pathname: string): string {
  const path = pathname.startsWith('/') ? pathname : `/${pathname || ''}`
  return `lovenrnb:stale-reload:v1:${path}`
}

/** True when this path has no reload timestamp inside the current window. */
export function shouldReloadStaleBuild(
  storedAt: string | null,
  now: number,
  windowMs: number = STALE_BUILD_RELOAD_WINDOW_MS,
): boolean {
  if (storedAt == null || storedAt === '') return true
  const then = Number(storedAt)
  if (!Number.isFinite(then)) return false
  return now - then >= windowMs
}

/**
 * Records a reload for this path and returns true once per window.
 * Returns false when storage cannot be read or written, so the caller does not loop.
 */
export function claimStaleBuildReload(
  storage: StaleReloadStorage,
  pathname: string,
  now: number,
): boolean {
  const key = staleBuildReloadKey(pathname)
  let stored: string | null
  try {
    stored = storage.getItem(key)
  } catch {
    return false
  }
  if (!shouldReloadStaleBuild(stored, now)) return false
  try {
    storage.setItem(key, String(now))
  } catch {
    return false
  }
  return true
}

/** Reload once for a stale chunk. Any other error, or a repeat, keeps the current screen. */
export function recoverStaleBuild(
  error: unknown,
  storage: StaleReloadStorage,
  pathname: string,
  now: number,
): 'reload' | 'show' {
  if (!isStaleBuildError(error)) return 'show'
  return claimStaleBuildReload(storage, pathname, now) ? 'reload' : 'show'
}
