/**
 * Express Checkout and Payment Element options for the public ticket sheet.
 * Apple Pay is the default wallet where the browser can show it.
 * Google Pay sits in More with Cash App and the other methods. Link is off.
 * The card accordion shows Card only. Stripe hides a method it cannot offer.
 */

/**
 * The Payment Request sheet is what Apple Pay and Google Pay open today.
 * requestPayerName is the name flag. Express Checkout has no separate name
 * flag; billingAddressRequired stays off so the sheet does not ask for an address.
 */
export const WALLET_PAYER_REQUEST = {
  requestPayerName: true,
  requestPayerEmail: true,
  requestPayerPhone: true,
} as const

const EXPRESS_BASE = {
  emailRequired: true,
  phoneNumberRequired: true,
  buttonHeight: 48,
  buttonTheme: { applePay: 'white' as const, googlePay: 'white' as const },
  buttonType: { applePay: 'buy' as const, googlePay: 'buy' as const },
  layout: { maxColumns: 1, maxRows: 1, overflow: 'auto' as const },
  business: { name: 'LoveNRnB' },
}

export function expressCheckoutOptions(userAgent: string) {
  const family = uaFamily(userAgent)
  const ios = family.startsWith('ios')
  const android = family.startsWith('android')
  return {
    ...EXPRESS_BASE,
    paymentMethodOrder: ios ? ['apple_pay'] : android ? ['google_pay'] : ['apple_pay', 'google_pay'],
    paymentMethods: {
      applePay: android ? 'never' as const : 'always' as const,
      googlePay: ios ? 'never' as const : 'always' as const,
      link: 'never' as const,
      paypal: 'never' as const,
      amazonPay: 'never' as const,
      klarna: 'never' as const,
    },
  }
}

export const MORE_PAYMENT_METHODS = [
  { id: 'google_pay', label: 'Google Pay' },
  { id: 'cashapp', label: 'Cash App Pay' },
  { id: 'klarna', label: 'Klarna' },
  { id: 'afterpay_clearpay', label: 'Afterpay' },
  { id: 'amazon_pay', label: 'Amazon Pay' },
] as const

export const CARD_PAYMENT_OPTIONS = {
  layout: {
    type: 'accordion' as const,
    visibleAccordionItemsCount: 1,
    radios: 'never' as const,
    defaultCollapsed: false,
  },
  paymentMethodOrder: ['card', 'google_pay', 'cashapp', 'klarna', 'afterpay_clearpay', 'amazon_pay'],
  wallets: { applePay: 'never' as const, googlePay: 'never' as const, link: 'never' as const },
}

/** Shown in the payment row while the wallet is probed. Never an empty pill. */
export function walletCheckingLabel(userAgent: string): string {
  const family = uaFamily(userAgent)
  if (family.startsWith('ios')) return 'Checking Apple Pay…'
  if (family.startsWith('android')) return 'Checking Google Pay…'
  return 'Checking payment…'
}

export function uaFamily(userAgent: string): string {
  const ua = userAgent.toLowerCase()
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) {
    if (ua.includes('crios')) return 'ios-chrome'
    if (ua.includes('fxios')) return 'ios-firefox'
    if (ua.includes('edgios')) return 'ios-edge'
    return 'ios-safari'
  }
  if (ua.includes('android')) {
    if (ua.includes('chrome')) return 'android-chrome'
    return 'android-other'
  }
  if (ua.includes('edg/')) return 'edge'
  if (ua.includes('chrome')) return 'chrome'
  if (ua.includes('safari')) return 'safari'
  return 'other'
}
