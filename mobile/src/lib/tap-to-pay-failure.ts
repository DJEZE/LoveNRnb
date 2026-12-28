import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Notifications from 'expo-notifications'
import { Alert, AppState } from 'react-native'
import { UNSHOWN_RESULT_KEY, parseUnshownResult, unshownResultNotice, type UnshownResult } from './tap-to-pay-errors'

/**
 * Makes sure staff find out when a Tap to Pay sale fails while they are not looking at it:
 *  - app in the background: a local notification;
 *  - app closed mid-sale: the sale is saved when it starts, so the next launch shows a notice.
 * Nothing here ever blocks or changes a payment.
 */
const NOTIFICATION_ID = 'tap-to-pay-result'
/** Backgrounded this long with no result: iOS has likely paused the app, so tell staff to check the sale. */
const NO_RESULT_SECONDS = 20

/** The sale this running app is handling now. Its own watch reports it, so the launch notice leaves it alone. */
let current: object | null = null
let noticeOpen = false
// One storage write or notification change at a time, in order.
let queue: Promise<unknown> = Promise.resolve()
const enqueue = (job: () => Promise<unknown>) => { queue = queue.then(job).catch(() => {}) }

const save = (r: UnshownResult) => enqueue(() => AsyncStorage.setItem(UNSHOWN_RESULT_KEY, JSON.stringify(r)))
const clear = () => enqueue(() => AsyncStorage.removeItem(UNSHOWN_RESULT_KEY))

const notify = (r: UnshownResult, seconds?: number) => enqueue(() => Notifications.scheduleNotificationAsync({
  identifier: NOTIFICATION_ID,
  content: { ...unshownResultNotice(r), sound: true },
  trigger: seconds ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds } : null,
}))
const clearNotification = () => {
  enqueue(() => Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID))
  enqueue(() => Notifications.dismissNotificationAsync(NOTIFICATION_ID))
}

/** Asks once, when Door mode opens. A "no" is fine: the in-app notice still works. */
export async function askForNotifications(): Promise<void> {
  try {
    const now = await Notifications.getPermissionsAsync()
    if (now.status === 'undetermined') await Notifications.requestPermissionsAsync()
  } catch {
    // Never in the way of selling.
  }
}

function openNotice(r: UnshownResult, onSeen: () => void) {
  noticeOpen = true
  const { title, body } = unshownResultNotice(r)
  Alert.alert(title, body, [{ text: 'OK', onPress: () => { noticeOpen = false; onSeen() } }], { cancelable: false })
}

/** On launch and on return to the app: shows the saved result, if there is one, and clears it once seen. */
export async function showUnshownResult(): Promise<void> {
  if (current || noticeOpen) return
  await queue
  const saved = parseUnshownResult(await AsyncStorage.getItem(UNSHOWN_RESULT_KEY).catch(() => null))
  if (!saved || current || noticeOpen || AppState.currentState !== 'active') return
  clearNotification()
  // A new sale may have started a fresh record while this was open; leave that one alone.
  openNotice(saved, () => { if (!current) clear() })
}

/** Call when a sale starts; then call failed() or succeeded() exactly once with its result. */
export function startSaleWatch({ amount, eventName, isOnScreen }: { amount: string; eventName: string; isOnScreen: () => boolean }) {
  const me = {}
  current = me
  const pending: UnshownResult = { status: 'pending', amount, eventName, reason: '' }
  let failure: UnshownResult | null = null
  clearNotification()
  save(pending)

  const end = () => {
    sub.remove()
    if (current !== me) return
    current = null
    clearNotification()
    clear()
  }
  /** The app is in front: the sale screen shows the failure, or a notice does if staff left that screen. */
  const show = (r: UnshownResult) => {
    if (isOnScreen()) { end(); return }
    sub.remove()
    clearNotification()
    openNotice(r, end)
  }
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      if (failure) show(failure)
      else clearNotification()
    } else if (state === 'background' && !failure) {
      notify(pending, NO_RESULT_SECONDS)
    }
  })

  return {
    failed(reason: string) {
      failure = { status: 'failed', amount, eventName, reason }
      if (current === me) save(failure)
      if (AppState.currentState === 'active') show(failure)
      else notify(failure) // Same id, so it replaces the "not confirmed" one.
    },
    succeeded: end,
  }
}
