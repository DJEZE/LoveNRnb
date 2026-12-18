/** Pure helpers for the Tap to Pay screens. No React Native imports, so they can be unit tested. */

export type StaffRoleName = 'admin' | 'door_staff' | 'fan'

/** Tap to Pay on iPhone needs iOS 16.4 or later (and an iPhone XS or newer). */
export const MIN_IOS = { major: 16, minor: 4 }

export function iosTooOld(version: string | number | null | undefined): boolean {
  const parts = String(version ?? '').split('.').map((p) => parseInt(p, 10))
  const major = Number.isFinite(parts[0]) ? parts[0] : 0
  const minor = Number.isFinite(parts[1]) ? parts[1] : 0
  if (major === 0) return false // unknown version: let Apple's own check decide
  return major < MIN_IOS.major || (major === MIN_IOS.major && minor < MIN_IOS.minor)
}

export const UPDATE_IOS_MESSAGE = 'Update iOS to use Tap to Pay on iPhone.'
export const ASK_ADMIN_MESSAGE = 'Ask a LoveNRnB admin to set up Tap to Pay on iPhone.'

export type TapToPayProblem = { kind: 'terms' | 'unsupported' | 'other'; message: string }

/** Turns an SDK error message into what staff should see. Door staff cannot accept Apple's terms; an admin has to. */
export function classifyTapToPayError(raw: string | null | undefined, role: StaffRoleName): TapToPayProblem {
  const text = (raw ?? '').trim()
  if (/terms/i.test(text)) {
    return role === 'admin'
      ? { kind: 'terms', message: "Accept Apple's Tap to Pay on iPhone terms to continue." }
      : { kind: 'terms', message: ASK_ADMIN_MESSAGE }
  }
  if (/(ios|os) ?(version|update)|unsupported|not supported|not available on this|os version/i.test(text)) {
    return { kind: 'unsupported', message: UPDATE_IOS_MESSAGE }
  }
  return { kind: 'other', message: text || 'Tap to Pay could not start. Try again.' }
}

export const EDUCATION_SHOWN_KEY = 'tapToPay:educationShown:v1'
export const awarenessDismissedKey = (userId: string) => `tapToPay:awarenessDismissed:${userId}`

/** 0..1 from the SDK, shown as a whole percent. */
export function progressPercent(progress: number | null | undefined): number {
  if (progress == null || !Number.isFinite(progress)) return 0
  return Math.max(0, Math.min(100, Math.round(progress * 100)))
}
