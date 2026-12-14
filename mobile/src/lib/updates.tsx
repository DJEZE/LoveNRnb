import * as Updates from 'expo-updates'
import { useEffect } from 'react'
import { AppState } from 'react-native'

/**
 * Checks for a new over-the-air update on launch and every time the app returns to the foreground,
 * downloads it, and restarts into it right away (no second launch needed). Does nothing in development.
 */
export function useAutoUpdate() {
  useEffect(() => {
    if (!Updates.isEnabled) return
    let busy = false
    const run = async () => {
      if (busy) return
      busy = true
      try {
        const check = await Updates.checkForUpdateAsync()
        if (check.isAvailable) {
          await Updates.fetchUpdateAsync()
          await Updates.reloadAsync()
        }
      } catch {
        // offline or no update: keep running the current version
      } finally {
        busy = false
      }
    }
    void run()
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void run() })
    return () => sub.remove()
  }, [])
}

/** Short text for the Profile screen so you can see exactly which JavaScript is running. */
export function updateInfo(): string {
  if (!Updates.isEnabled) return 'Updates off (development)'
  const id = Updates.updateId ? Updates.updateId.slice(0, 8) : 'built-in'
  return `Update ${id} · ${Updates.channel ?? 'no channel'} · runtime ${(Updates.runtimeVersion ?? '').slice(0, 8)}`
}
