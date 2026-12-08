import { blockedEmailTldMessage } from './email-typo'

export const BUYER_GENDERS = ['FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] as const

export type BuyerGender = (typeof BUYER_GENDERS)[number]

/** Choices a buyer can pick. Older orders may still store NON_BINARY. */
export const CHECKOUT_GENDERS = ['FEMALE', 'MALE', 'PREFER_NOT_TO_SAY'] as const

export type CheckoutGender = (typeof CHECKOUT_GENDERS)[number]

export const GENDER_LABELS: Record<BuyerGender, string> = {
  FEMALE: 'Female',
  MALE: 'Male',
  NON_BINARY: 'Non-binary',
  PREFER_NOT_TO_SAY: 'Prefer not to say',
}

export const GENDER_REQUIRED_ERROR = 'Choose a gender to pay.'

export type CheckoutBuyer = {
  firstName: string
  lastName: string
  name: string
  email: string
  phone: string
  gender: CheckoutGender
}

export function splitPersonName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0], lastName: '' }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') }
}

export function parseBuyerGender(value: string | null | undefined): BuyerGender | null | 'invalid' {
  const trimmed = value?.trim() ?? ''
  if (!trimmed) return null
  const upper = trimmed.toUpperCase()
  if ((BUYER_GENDERS as readonly string[]).includes(upper)) return upper as BuyerGender
  return 'invalid'
}

export function requireCheckoutGender(value: string | null | undefined):
  | { ok: true; gender: CheckoutGender }
  | { ok: false; error: string } {
  const parsed = parseBuyerGender(value)
  if (parsed === 'FEMALE' || parsed === 'MALE' || parsed === 'PREFER_NOT_TO_SAY') {
    return { ok: true, gender: parsed }
  }
  return { ok: false, error: GENDER_REQUIRED_ERROR }
}

function clean(value: string | null | undefined): string {
  return value?.trim() ?? ''
}

/** Public checkout always collects the same contact fields, including a $0 order. */
export function parsePublicCheckout(body: {
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  phone?: string | null
  gender?: string | null
}): { ok: true; buyer: CheckoutBuyer } | { ok: false; error: string } {
  const firstName = clean(body.firstName)
  const lastName = clean(body.lastName)
  const email = clean(body.email).toLowerCase()
  const phone = clean(body.phone)
  const gender = requireCheckoutGender(body.gender)
  if (!firstName || firstName.length > 60) return { ok: false, error: 'Enter a first name.' }
  if (!lastName || lastName.length > 60) return { ok: false, error: 'Enter a last name.' }
  if (!email || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }
  const blockedEmail = blockedEmailTldMessage(email)
  if (blockedEmail) return { ok: false, error: blockedEmail }
  if (!phone || phone.length > 40) return { ok: false, error: 'Enter a phone number.' }
  if (!gender.ok) return gender
  const name = `${firstName} ${lastName}`
  if (name.length > 120) return { ok: false, error: 'That name is too long.' }
  return {
    ok: true,
    buyer: { firstName, lastName, name, email, phone, gender: gender.gender },
  }
}

/**
 * A typed field wins. If the wallet sheet returns no name, email, or phone,
 * the form field is used. If both are missing, payment is blocked.
 */
export function buyerForPayment(
  step: {
    firstName?: string | null
    lastName?: string | null
    email?: string | null
    phone?: string | null
    gender?: string | null
  },
  wallet?: { name?: string | null; email?: string | null; phone?: string | null },
) {
  const walletName = splitPersonName(clean(wallet?.name))
  return parsePublicCheckout({
    firstName: clean(step.firstName) || walletName.firstName,
    lastName: clean(step.lastName) || walletName.lastName,
    email: clean(step.email) || clean(wallet?.email),
    phone: clean(step.phone) || clean(wallet?.phone),
    gender: step.gender,
  })
}

export function checkoutBuyerMetadata(input: {
  name: string
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  phone?: string | null
  gender?: string | null
}): Record<string, string> {
  const explicitFirst = clean(input.firstName)
  const explicitLast = clean(input.lastName)
  const split = splitPersonName(input.name)
  const firstName = explicitFirst || split.firstName
  const lastName = explicitLast || split.lastName
  const email = clean(input.email).toLowerCase()
  const phone = clean(input.phone)
  const gender = parseBuyerGender(input.gender)
  const metadata: Record<string, string> = {}
  if (firstName) metadata.buyer_first_name = firstName.slice(0, 100)
  if (lastName) metadata.buyer_last_name = lastName.slice(0, 100)
  if (email) metadata.buyer_email = email.slice(0, 200)
  if (phone) metadata.buyer_phone = phone.slice(0, 40)
  if (gender && gender !== 'invalid') metadata.buyer_gender = gender
  return metadata
}

export type StoredBuyer = {
  email: string
  name: string
  phone: string | null
  buyerFirstName: string | null
  buyerLastName: string | null
  buyerPhone: string | null
  buyerGender: BuyerGender | null
}

/**
 * Metadata from our checkout wins. Billing details on the PaymentIntent fill
 * any name, email, or phone the metadata does not have. The hold is last.
 */
export function buyerForOrder(input: {
  email: string
  holdName: string
  holdPhone: string | null
  metadata: Record<string, string>
  stripeName?: string | null
  billingName?: string | null
  billingEmail?: string | null
  billingPhone?: string | null
}): StoredBuyer {
  let firstName = clean(input.metadata.buyer_first_name)
  let lastName = clean(input.metadata.buyer_last_name)
  if (!firstName && !lastName) {
    const split = splitPersonName(clean(input.billingName) || clean(input.stripeName) || clean(input.holdName))
    firstName = split.firstName
    lastName = split.lastName
  }
  const gender = parseBuyerGender(input.metadata.buyer_gender)
  const phone = clean(input.metadata.buyer_phone) || clean(input.billingPhone) || clean(input.holdPhone) || null
  const email = clean(input.metadata.buyer_email) || clean(input.billingEmail) || clean(input.email)
  const name = [firstName, lastName].filter(Boolean).join(' ') || clean(input.billingName) || clean(input.holdName) || clean(input.stripeName)
  return {
    email: email.toLowerCase(),
    name,
    phone,
    buyerFirstName: firstName || null,
    buyerLastName: lastName || null,
    buyerPhone: phone,
    buyerGender: gender === 'invalid' ? null : gender,
  }
}
