import { Platform } from 'react-native'
import { nativeTapToPayEducation } from '../../modules/tap-to-pay-education/src'

/**
 * Apple's official "how to tap" education. On iOS 18+ the native module shows Apple's own screens
 * (ProximityReaderDiscovery). On older iOS, or if Apple's screens cannot be shown, the in-app
 * <TapToPayEducationHost /> modal (contactless cards, Apple Pay and wallets, PIN entry) is shown instead.
 */
const listeners = new Set<() => void>()

/** Used by <TapToPayEducationHost /> to learn when to show the in-app version. */
export function onEducationFallback(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/**
 * iOS shows one full-screen sheet at a time. Education that opens by itself waits here until the one-time
 * launch screen (<TapToPayIntro />) is closed or known not to be needed.
 */
let introDone = false
let waiting: (() => void)[] = []
export function holdEducationForIntro() { introDone = false }
export function releaseEducation() {
  introDone = true
  const run = waiting
  waiting = []
  run.forEach((go) => go())
}
export function afterIntro(): Promise<void> {
  return introDone ? Promise.resolve() : new Promise((resolve) => { waiting.push(resolve) })
}

function iosMajor(): number {
  return Platform.OS === 'ios' ? parseInt(String(Platform.Version), 10) || 0 : 0
}

export async function presentTapToPayEducation(): Promise<'native' | 'fallback'> {
  if (Platform.OS !== 'ios') return 'fallback'
  if (nativeTapToPayEducation && iosMajor() >= 18) {
    try {
      const result = await nativeTapToPayEducation.presentEducation()
      if (result === 'presented') return 'native'
    } catch {
      // fall through to the in-app version
    }
  }
  listeners.forEach((listener) => listener())
  return 'fallback'
}
