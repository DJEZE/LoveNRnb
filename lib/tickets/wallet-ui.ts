/**
 * Express Checkout and Payment Element options for the public ticket sheet.
 * Apple Pay is the one full-width button. Card and Cash App stay visible.
 * Google Pay is the first method inside the Payment Element More list.
 * Link stays off. Stripe hides a method it cannot offer, so the row is never an empty box.
 */

export const EXPRESS_CHECKOUT_OPTIONS = {
  emailRequired: true,
  phoneNumberRequired: true,
  buttonHeight: 48,
  buttonTheme: { applePay: 'white' as const, googlePay: 'white' as const },
  buttonType: { applePay: 'buy' as const, googlePay: 'buy' as const },
  layout: { maxColumns: 1, maxRows: 1, overflow: 'auto' as const },
  paymentMethodOrder: ['apple_pay'],
  paymentMethods: {
    applePay: 'always' as const,
    googlePay: 'never' as const,
    link: 'never' as const,
    paypal: 'never' as const,
    amazonPay: 'never' as const,
    klarna: 'never' as const,
  },
  business: { name: 'LoveNRnB' },
}

export const CARD_PAYMENT_OPTIONS = {
  layout: {
    type: 'accordion' as const,
    visibleAccordionItemsCount: 2,
    radios: 'never' as const,
    defaultCollapsed: false,
  },
  paymentMethodOrder: ['card', 'cashapp', 'google_pay', 'afterpay_clearpay', 'klarna', 'amazon_pay'],
  wallets: { applePay: 'never' as const, googlePay: 'auto' as const, link: 'never' as const },
  walletOptions: { emailRequired: true, phoneNumberRequired: true },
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
