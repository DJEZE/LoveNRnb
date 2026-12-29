import type { StaffRole } from './api'

/** `checkedAt` 0 means the server has not answered for this user yet, so `role` is only a placeholder. */
export type RoleState = { userId: string | null; role: StaffRole; checkedAt: number; failed: boolean }

export const ROLE_TTL_MS = 2 * 60 * 1000
const RETRY_MS = [3000, 6000, 12000, 30000, 60000]
const EMPTY: RoleState = { userId: null, role: 'fan', checkedAt: 0, failed: false }

// One answer for the whole app. Every screen reads this instead of asking the server itself.
let state = EMPTY
let running: { userId: string; done: Promise<void> } | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let retries = 0
const listeners = new Set<() => void>()

function set(next: RoleState) {
  state = next
  listeners.forEach((l) => l())
}
function stopRetrying() {
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = null
  retries = 0
}

export const roleState = () => state
export function subscribeRole(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Only for a real sign-out. */
export function clearRole() {
  stopRetrying()
  if (state !== EMPTY) set(EMPTY)
}

/**
 * Asks the server unless an answer is on its way or newer than ROLE_TTL_MS. Any failure keeps the last known role.
 * If there is no answer yet at all, it tries again a few times by itself.
 */
export function checkRole(userId: string, fetchRole: () => Promise<StaffRole>): Promise<void> {
  if (state.userId !== userId) {
    stopRetrying()
    set({ ...EMPTY, userId })
  }
  if (running?.userId === userId) return running.done
  if (state.checkedAt && Date.now() - state.checkedAt < ROLE_TTL_MS) return Promise.resolve()
  const run = { userId, done: Promise.resolve() }
  running = run
  run.done = (async () => {
    try {
      const role = await fetchRole()
      if (state.userId !== userId) return
      stopRetrying()
      set({ userId, role, checkedAt: Date.now(), failed: false })
    } catch {
      if (state.userId !== userId || state.checkedAt) return
      set({ ...state, failed: true })
      if (retryTimer) clearTimeout(retryTimer)
      retryTimer = retries < RETRY_MS.length ? setTimeout(() => { retryTimer = null; void checkRole(userId, fetchRole) }, RETRY_MS[retries++]) : null
    } finally {
      if (running === run) running = null
    }
  })()
  return run.done
}
