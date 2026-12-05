export const BUYER_GENDERS = ['FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] as const

export type BuyerGender = (typeof BUYER_GENDERS)[number]

export const GENDER_LABELS: Record<BuyerGender, string> = {
  FEMALE: 'Female',
  MALE: 'Male',
  NON_BINARY: 'Non-binary',
  PREFER_NOT_TO_SAY: 'Prefer not to say',
}

export type CheckoutBuyer = {
  firstName: string
  lastName: string
  name: string
  email: string
  phone: string
  gender: BuyerGender | null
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
  const gender = parseBuyerGender(body.gender)
  if (!firstName || firstName.length > 60) return { ok: false, error: 'Enter a first name.' }
  if (!lastName || lastName.length > 60) return { ok: false, error: 'Enter a last name.' }
  if (!email || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }
  if (!phone || phone.length > 40) return { ok: false, error: 'Enter a phone number.' }
  if (gender === 'invalid') return { ok: false, error: 'Choose a gender or leave it blank.' }
  const name = `${firstName} ${lastName}`
  if (name.length > 120) return { ok: false, error: 'That name is too long.' }
  return {
    ok: true,
    buyer: { firstName, lastName, name, email, phone, gender },
  }
}

/**
 * Card checkout uses the step-2 fields. Apple Pay can fill any field the buyer
 * left blank, and a field they did type wins over the wallet sheet.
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
  const walletName = splitPersonName(wallet?.name ?? '')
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
  phone?: string | null
  gender?: string | null
}): Record<string, string> {
  const explicitFirst = clean(input.firstName)
  const explicitLast = clean(input.lastName)
  const split = splitPersonName(input.name)
  const firstName = explicitFirst || split.firstName
  const lastName = explicitLast || split.lastName
  const phone = clean(input.phone)
  const gender = parseBuyerGender(input.gender)
  const metadata: Record<string, string> = {}
  if (firstName) metadata.buyer_first_name = firstName.slice(0, 100)
  if (lastName) metadata.buyer_last_name = lastName.slice(0, 100)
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

/** Metadata wins. A missing name is split from the Stripe customer name, then the hold name. */
export function buyerForOrder(input: {
  email: string
  holdName: string
  holdPhone: string | null
  metadata: Record<string, string>
  stripeName?: string | null
}): StoredBuyer {
  let firstName = clean(input.metadata.buyer_first_name)
  let lastName = clean(input.metadata.buyer_last_name)
  if (!firstName && !lastName) {
    const split = splitPersonName(input.stripeName || input.holdName || '')
    firstName = split.firstName
    lastName = split.lastName
  }
  const gender = parseBuyerGender(input.metadata.buyer_gender)
  const phone = clean(input.metadata.buyer_phone) || clean(input.holdPhone) || null
  const name = [firstName, lastName].filter(Boolean).join(' ') || clean(input.holdName) || clean(input.stripeName)
  return {
    email: input.email.trim().toLowerCase(),
    name,
    phone,
    buyerFirstName: firstName || null,
    buyerLastName: lastName || null,
    buyerPhone: phone,
    buyerGender: gender === 'invalid' ? null : gender,
  }
}
