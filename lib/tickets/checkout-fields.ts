import {
  GENDER_REQUIRED_ERROR,
  parsePublicCheckout,
  requireCheckoutGender,
  type CheckoutBuyer,
} from './buyer'
import { blockedEmailTldMessage } from './email-typo'

/** Top to bottom on the live checkout step. Pay stays pinned under Total due. */
export const CHECKOUT_SECTION_ORDER = [
  'order-summary',
  'buyer-fields',
  'attendee-questions',
  'payment-method',
  'total-due',
  'pay',
] as const

export const CHECKOUT_FIELD_ORDER = ['firstName', 'lastName', 'email', 'phone', 'gender'] as const

export type CheckoutField = (typeof CHECKOUT_FIELD_ORDER)[number]

export type CheckoutContactInput = {
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  phone?: string | null
  gender?: string | null
}

export type CheckoutFieldErrors = Partial<Record<CheckoutField, string>>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function clean(value: string | null | undefined): string {
  return value?.trim() ?? ''
}

/**
 * A buyer phone is 10 to 15 digits, with optional +, spaces, dashes, dots, and parentheses.
 * A leading + is the only place a plus may appear.
 */
export function isCheckoutPhone(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length < 7 || trimmed.length > 40) return false
  if (!/^[+().\-\s0-9]+$/.test(trimmed)) return false
  if (trimmed.includes('+') && !trimmed.startsWith('+')) return false
  if ((trimmed.match(/\+/g) ?? []).length > 1) return false
  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15
}

function emailFieldError(email: string, required: boolean): string | undefined {
  if (!email) return required ? 'Enter a valid email address.' : undefined
  if (email.length > 200 || !EMAIL.test(email)) return 'Enter a valid email address.'
  return blockedEmailTldMessage(email) ?? undefined
}

function nameErrors(firstName: string, lastName: string, errors: CheckoutFieldErrors) {
  if (!firstName || firstName.length > 60) errors.firstName = 'Enter a first name.'
  if (!lastName || lastName.length > 60) errors.lastName = 'Enter a last name.'
  if (!errors.firstName && !errors.lastName && `${firstName} ${lastName}`.length > 120) {
    errors.firstName = 'That name is too long.'
  }
}

function contactFormatErrors(
  input: CheckoutContactInput,
  requireContact: boolean,
): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {}
  const firstName = clean(input.firstName)
  const lastName = clean(input.lastName)
  const email = clean(input.email).toLowerCase()
  const phone = clean(input.phone)

  if (requireContact) {
    nameErrors(firstName, lastName, errors)
    const emailProblem = emailFieldError(email, true)
    if (emailProblem) errors.email = emailProblem
    if (!phone) errors.phone = 'Enter a phone number.'
    else if (!isCheckoutPhone(phone)) errors.phone = 'Enter a valid phone number.'
  } else {
    if (firstName.length > 60) errors.firstName = 'Enter a first name.'
    if (lastName.length > 60) errors.lastName = 'Enter a last name.'
    if (!errors.firstName && !errors.lastName && firstName && lastName && `${firstName} ${lastName}`.length > 120) {
      errors.firstName = 'That name is too long.'
    }
    const emailProblem = emailFieldError(email, false)
    if (emailProblem) errors.email = emailProblem
    if (phone && !isCheckoutPhone(phone)) errors.phone = 'Enter a valid phone number.'
  }
  if (!requireCheckoutGender(input.gender).ok) errors.gender = GENDER_REQUIRED_ERROR
  return errors
}

/** Every field, in checkout order. Used before confirmPayment and redirect methods. */
export function checkoutFieldErrors(input: CheckoutContactInput): CheckoutFieldErrors {
  return contactFormatErrors(input, true)
}

export function firstCheckoutField(errors: CheckoutFieldErrors): CheckoutField | null {
  return CHECKOUT_FIELD_ORDER.find((field) => errors[field]) ?? null
}

/** Maps a single checkout message onto the field that should scroll into view. */
export function checkoutErrorTarget(message: string): { errors: CheckoutFieldErrors; field: CheckoutField } {
  const field: CheckoutField = /last name/i.test(message)
    ? 'lastName'
    : /email/i.test(message)
      ? 'email'
      : /phone/i.test(message)
        ? 'phone'
        : /gender/i.test(message)
          ? 'gender'
          : 'firstName'
  return { errors: { [field]: message }, field }
}

export type PaymentAttempt = 'wallet' | 'confirm'

/**
 * Apple Pay and Google Pay open a wallet sheet. Card and the redirect methods
 * (Cash App Pay, Klarna, Afterpay, Amazon Pay) go through confirmPayment.
 */
export function paymentAttemptKind(
  choice: 'wallet' | 'card' | 'more',
  moreMethodId: string,
): PaymentAttempt {
  if (choice === 'wallet') return 'wallet'
  if (choice === 'more' && moreMethodId === 'google_pay') return 'wallet'
  return 'confirm'
}

export const REDIRECT_PAYMENT_METHOD_IDS = ['cashapp', 'klarna', 'afterpay_clearpay', 'amazon_pay'] as const

/**
 * Apple Pay, Google Pay, card, and redirect methods all need a name, email,
 * phone, and gender from the form. The wallet sheet is not asked for contact.
 */
export function paymentContactGate(
  input: CheckoutContactInput,
  attempt: PaymentAttempt,
):
  | { ok: true; buyer: CheckoutBuyer | null }
  | { ok: false; errors: CheckoutFieldErrors; field: CheckoutField } {
  const errors = contactFormatErrors(input, attempt === 'wallet' || attempt === 'confirm')
  const field = firstCheckoutField(errors)
  if (field) return { ok: false, errors, field }
  const parsed = parsePublicCheckout(input)
  if (!parsed.ok) return { ok: false, errors: { firstName: parsed.error }, field: 'firstName' }
  return { ok: true, buyer: parsed.buyer }
}

/** Sent with confirmPayment so a redirect still carries the buyer we already checked. */
export function checkoutBillingDetails(buyer: Pick<CheckoutBuyer, 'firstName' | 'lastName' | 'email' | 'phone'>) {
  return {
    name: `${buyer.firstName} ${buyer.lastName}`,
    email: buyer.email,
    phone: buyer.phone,
  }
}
