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

/** The parts of a Stripe Terminal error used here. A plain message string works too. */
export type TapToPayErrorInput =
  | string
  | null
  | undefined
  | { code?: string; message?: string; metadata?: Record<string, unknown> }

/**
 * There is no JavaScript code just for "terms not yet accepted": Stripe's React Native SDK (6.0.0,
 * ios/Errors.swift) reports tapToPayReaderTOSNotYetAccepted and tapToPayReaderTOSAcceptanceFailed as this one.
 */
const TERMS_CODE = 'READER_SOFTWARE_UPDATE_FAILED'
/** Stripe's wording, or the name of Apple's own error (accountNotLinked = terms not accepted). */
const TERMS_TEXT = /terms|\btos\b|TOS(NotYet|Acceptance)|account ?(not ?link|link)/i
/** The same code also covers real setup failures. These words mean it was one of those, not the terms. */
const SETUP_TEXT = /prepar|expired|battery|passcode|internet|network|connection|time[d]? ?out|server|banned|busy|interrupt/i

function isTermsError(code: string, text: string, metadata: Record<string, unknown>): boolean {
  const appleName = typeof metadata.tapToPayReaderErrorName === 'string' ? metadata.tapToPayReaderErrorName : ''
  if (TERMS_TEXT.test(text) || TERMS_TEXT.test(appleName)) return true
  return code === TERMS_CODE && !metadata.prepareFailedReason && !SETUP_TEXT.test(`${text} ${appleName}`)
}

/** Keeps the code, message and metadata of whatever was thrown, so nothing is lost before classifying. */
export function asTapToPayError(e: unknown): TapToPayErrorInput {
  return e && typeof e === 'object' ? (e as Exclude<TapToPayErrorInput, string | null | undefined>) : String(e ?? '')
}

/** Turns an SDK error into what staff should see. Door staff cannot accept Apple's terms; an admin has to. */
export function classifyTapToPayError(raw: TapToPayErrorInput, role: StaffRoleName): TapToPayProblem {
  const error = typeof raw === 'string' ? { message: raw } : raw ?? {}
  const text = (error.message ?? '').trim()
  if (isTermsError(('code' in error && error.code) || '', text, ('metadata' in error && error.metadata) || {})) {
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

export const UNSHOWN_RESULT_KEY = 'tapToPay:unshownResult:v1'

/** A Tap to Pay sale whose result the staffer has not seen yet. "pending" = the app closed before any result. */
export type UnshownResult = { status: 'pending' | 'failed'; amount: string; eventName: string; reason: string }

export function parseUnshownResult(raw: string | null): UnshownResult | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<UnshownResult> | null
    if (!v || (v.status !== 'pending' && v.status !== 'failed')) return null
    return { status: v.status, amount: String(v.amount ?? ''), eventName: String(v.eventName ?? ''), reason: String(v.reason ?? '') }
  } catch {
    return null
  }
}

/**
 * The words for the phone notification and the in-app notice. A pending sale may still have gone through,
 * so it never claims there was no charge.
 */
export function unshownResultNotice(r: UnshownResult): { title: string; body: string } {
  const sale = [r.amount, r.eventName].filter(Boolean).join(' · ')
  const reason = r.status === 'pending'
    ? 'The app closed before the result showed. Check the order before charging again.'
    : r.reason || 'The payment was not approved.'
  return {
    title: r.status === 'pending' ? 'Payment not confirmed' : 'Payment not completed',
    body: sale ? `${sale}\n${reason}` : reason,
  }
}
