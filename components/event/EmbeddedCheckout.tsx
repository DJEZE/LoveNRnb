'use client'

import { browserSourceDomain, type MetaBrandParams } from '@/lib/meta/brand-params'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import { loadStripe, type PaymentRequest, type Stripe, type StripeExpressCheckoutElementConfirmEvent } from '@stripe/stripe-js'
import { ChevronDown } from 'lucide-react'
import { buyerForPayment } from '@/lib/tickets/buyer'
import { checkoutErrorTarget, paymentAttemptKind, paymentContactGate, type CheckoutField, type CheckoutFieldErrors } from '@/lib/tickets/checkout-fields'
import { formatCents } from '@/lib/tickets/money'
import { ticketReturnPath } from '@/lib/tickets/return-path'
import { CARD_PAYMENT_OPTIONS, WALLET_PAYER_REQUEST, checkoutPaymentMenu, keepWalletRequest, uaFamily, walletCheckingLabel } from '@/lib/tickets/wallet-ui'
import { browserPurchase, centsToDollars, readBrowserMetaCookies, takePurchaseSlot } from '@/lib/meta/events'
import { MarketingConsentNotice } from '@/components/legal/MarketingConsentNotice'
import { setAdvancedMatching, setExternalId, trackAddPaymentInfo, trackPurchase } from '@/lib/meta/pixel'

const stripeCache = new Map<string, Promise<Stripe | null>>()

function stripeFor(publishableKey: string) {
  const cached = stripeCache.get(publishableKey)
  if (cached) return cached
  const created = loadStripe(publishableKey)
  stripeCache.set(publishableKey, created)
  return created
}

/** Call this as early as possible to start Stripe.js loading before the user reaches checkout. */
export function preloadStripe(publishableKey: string) {
  if (publishableKey.trim()) stripeFor(publishableKey)
}

type Item = { ticketTypeId: string; quantity: number }

type Buyer = {
  firstName: string
  lastName: string
  email: string
  phone: string
  gender: string | null
}

export type StartPayment = (payer: Buyer) => Promise<{ clientSecret: string; paymentIntentId: string; amountCents: number } | { error: string }>

export function EmbeddedCheckout({
  publishableKey,
  amountCents,
  currency,
  items,
  buyer,
  agreed,
  payDock,
  onNeedAgreement,
  onMode,
  onBuyer,
  onContactInvalid,
  eventId,
  eventName,
  metaBrand,
  promoCodeId,
  savePaymentMethod,
  customerSessionClientSecret,
  admissions,
  startPayment,
}: {
  publishableKey: string
  amountCents: number
  currency: string
  items: Item[]
  buyer: Buyer
  agreed: boolean
  payDock: HTMLElement | null
  onNeedAgreement: () => void
  onMode: (mode: 'wallet' | 'card' | 'more') => void
  onBuyer?: (buyer: Buyer) => void
  onContactInvalid: (errors: CheckoutFieldErrors, field: CheckoutField) => void
  eventId?: string
  eventName?: string
  metaBrand?: MetaBrandParams
  promoCodeId?: string
  savePaymentMethod?: boolean
  customerSessionClientSecret?: string | null
  /** People admitted (a 2-pack counts 2). Same number the server sends to Meta. */
  admissions?: number
  /** Starts the payment through another endpoint (FIFTY FRIDAYS bookings). Same Stripe fields and return page. */
  startPayment?: StartPayment
}) {
  const stripePromise = useMemo(() => stripeFor(publishableKey), [publishableKey])
  const options = useMemo(() => ({
    mode: 'payment' as const,
    amount: amountCents,
    currency: currency.toLowerCase(),
    ...(customerSessionClientSecret ? { customerSessionClientSecret } : {}),
    appearance: {
      theme: 'night' as const,
      variables: {
        colorPrimary: '#ffffff',
        colorBackground: '#000000',
        colorText: '#ffffff',
        colorDanger: '#CC0000',
        borderRadius: '0px',
        fontFamily: 'system-ui, sans-serif',
      },
    },
  }), [amountCents, currency, customerSessionClientSecret])

  return (
    <Elements stripe={stripePromise} options={options}>
      <CheckoutFields
        amountCents={amountCents}
        currency={currency}
        items={items}
        buyer={buyer}
        agreed={agreed}
        payDock={payDock}
        onNeedAgreement={onNeedAgreement}
        onMode={onMode}
        onBuyer={onBuyer}
        onContactInvalid={onContactInvalid}
        eventId={eventId}
        eventName={eventName}
        metaBrand={metaBrand}
        promoCodeId={promoCodeId}
        savePaymentMethod={savePaymentMethod}
        customerSessionClientSecret={customerSessionClientSecret}
        admissions={admissions}
        startPayment={startPayment}
      />
    </Elements>
  )
}

function CheckoutFields({
  amountCents,
  currency,
  items,
  buyer,
  agreed,
  payDock,
  onNeedAgreement,
  onMode,
  onBuyer,
  onContactInvalid,
  eventId,
  eventName,
  metaBrand,
  promoCodeId,
  savePaymentMethod,
  admissions,
  startPayment,
}: {
  amountCents: number
  currency: string
  items: Item[]
  buyer: Buyer
  agreed: boolean
  payDock: HTMLElement | null
  onNeedAgreement: () => void
  onMode: (mode: 'wallet' | 'card' | 'more') => void
  onBuyer?: (buyer: Buyer) => void
  onContactInvalid: (errors: CheckoutFieldErrors, field: CheckoutField) => void
  eventId?: string
  eventName?: string
  metaBrand?: MetaBrandParams
  promoCodeId?: string
  savePaymentMethod?: boolean
  customerSessionClientSecret?: string | null
  admissions?: number
  /** Starts the payment through another endpoint (FIFTY FRIDAYS bookings). Same Stripe fields and return page. */
  startPayment?: StartPayment
}) {
  const stripe = useStripe()
  const elements = useElements()
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(true)
  const [wallet, setWallet] = useState<'apple_pay' | null>(null)
  const [googlePayAvailable, setGooglePayAvailable] = useState(false)
  const [choice, setChoice] = useState<'wallet' | 'card' | 'more'>('card')
  const [moreId, setMoreId] = useState<string>('cashapp')
  const [menuOpen, setMenuOpen] = useState(false)
  const [moreExpanded, setMoreExpanded] = useState(false)
  const walletRequest = useRef<PaymentRequest | null>(null)
  const reported = useRef(false)
  const buyerRef = useRef(buyer)
  const onBuyerRef = useRef(onBuyer)
  const onContactInvalidRef = useRef(onContactInvalid)
  const payWithMethodRef = useRef<(payer: Buyer, paymentMethodId: string, complete: (status: 'success' | 'fail') => void) => void>(() => {})
  const lastPaymentMethod = useRef<string | null>(null)
  const walletKind = useRef<'apple_pay' | 'google_pay' | null>(null)
  const trackPaymentMethodRef = useRef<(method: string) => void>(() => {})
  buyerRef.current = buyer
  onBuyerRef.current = onBuyer
  onContactInvalidRef.current = onContactInvalid

  function trackPaymentMethod(method: string) {
    if (!eventId || !eventName || !method) return
    if (lastPaymentMethod.current === method) return
    lastPaymentMethod.current = method
    setAdvancedMatching(buyerRef.current)
    trackAddPaymentInfo({
      content_name: eventName,
      content_ids: [eventId],
      content_type: 'product',
      contents: [{ id: eventId, quantity: admissions ?? items.reduce((sum, item) => sum + item.quantity, 0) }],
      currency: 'USD',
      value: centsToDollars(amountCents),
      ...metaBrand,
      source_domain: browserSourceDomain(),
    })
  }
  trackPaymentMethodRef.current = trackPaymentMethod

  function recordPurchase(status: string | null | undefined, paymentIntentId: string) {
    if (!eventId || !eventName) return
    const purchase = browserPurchase({
      status,
      paymentIntentId,
      totalCents: amountCents,
      contentName: eventName,
      contentId: eventId,
      numItems: admissions ?? items.reduce((sum, item) => sum + item.quantity, 0),
    })
    if (!purchase) return
    // /buy/success checks the same guard, so the redirect page never repeats this Purchase.
    try { if (!takePurchaseSlot(paymentIntentId, window.sessionStorage)) return } catch { /* storage blocked */ }
    setAdvancedMatching(buyerRef.current)
    trackPurchase(purchase.params, purchase.eventId)
  }
  const checkingLabel = walletCheckingLabel(typeof navigator === 'undefined' ? '' : navigator.userAgent)

  useEffect(() => {
    if (!stripe) return
    let cancelled = false
    const request = stripe.paymentRequest({
      country: 'US',
      currency: currency.toLowerCase(),
      total: { label: 'Total due', amount: amountCents },
      ...WALLET_PAYER_REQUEST,
    })
    request.on('paymentmethod', (event) => {
      const chosen = buyerForPayment(buyerRef.current)
      if (!chosen.ok) {
        event.complete('fail')
        const target = checkoutErrorTarget(chosen.error)
        onContactInvalidRef.current(target.errors, target.field)
        setError(chosen.error)
        return
      }
      onBuyerRef.current?.(chosen.buyer)
      trackPaymentMethodRef.current(walletKind.current === 'google_pay' ? 'google_pay' : 'apple_pay')
      payWithMethodRef.current(chosen.buyer, event.paymentMethod.id, (status) => event.complete(status))
    })
    request.canMakePayment().then((result) => {
      if (cancelled) return
      const applePay = result?.applePay === true
      const googlePay = result?.googlePay === true
      reportWallets({ applePay, googlePay, link: false }, 'wallet_availability')
      const menu = checkoutPaymentMenu(applePay)
      setGooglePayAvailable(googlePay)
      walletRequest.current = keepWalletRequest({ applePay, googlePay }) ? request : null
      walletKind.current = applePay ? 'apple_pay' : googlePay ? 'google_pay' : null
      setWallet(menu.wallet)
      setChoice((current) => (current === 'more' ? current : menu.choice))
      setChecking(false)
    }).catch((err: unknown) => {
      if (cancelled) return
      reportWallets(undefined, 'load_error', err instanceof Error ? err.message : 'wallet unavailable')
      walletKind.current = null
      setGooglePayAvailable(false)
      walletRequest.current = null
      setWallet(null)
      setChoice('card')
      setChecking(false)
    })
    return () => { cancelled = true }
  }, [stripe, amountCents, currency])

  useEffect(() => {
    const googlePaySelected = choice === 'more' && moreId === 'google_pay'
    onMode(checking || (choice === 'wallet' && wallet) || googlePaySelected ? 'wallet' : choice === 'more' ? 'more' : 'card')
  }, [checking, choice, wallet, moreId, onMode])

  function reportWallets(methods: { applePay?: boolean; googlePay?: boolean; link?: boolean } | undefined, kind: 'wallet_availability' | 'load_error', message?: string) {
    const applePay = methods?.applePay === true
    const googlePay = methods?.googlePay === true
    const link = methods?.link === true
    if (kind === 'wallet_availability' && reported.current) return
    if (kind === 'wallet_availability') reported.current = true
    const family = uaFamily(typeof navigator === 'undefined' ? '' : navigator.userAgent)
    void fetch('/api/tickets/wallet-availability', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        kind: kind === 'load_error' ? 'load_error' : 'availability',
        applePay,
        googlePay,
        link,
        ua_family: family,
        ...(message ? { error: message } : {}),
      }),
    }).catch(() => undefined)
  }
  async function startIntent(payer: Buyer): Promise<{ clientSecret: string; paymentIntentId: string } | null> {
    if (startPayment) {
      const own = await startPayment(payer)
      if ('error' in own) { setError(own.error); return null }
      if (own.amountCents !== amountCents) { setError('The price changed. Reload the page and try again.'); return null }
      return own
    }
    const idempotencyKey = crypto.randomUUID()
    const res = await fetch('/api/tickets/payment-intent', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify({
        items,
        firstName: payer.firstName,
        lastName: payer.lastName,
        email: payer.email,
        phone: payer.phone,
        gender: payer.gender,
        promoCodeId: promoCodeId ?? null,
        savePaymentMethod: savePaymentMethod === true,
        ...readBrowserMetaCookies(),
      }),
    })
    const data = await res.json().catch(() => ({})) as {
      error?: string
      clientSecret?: string
      paymentIntentId?: string
      amountCents?: number
      externalId?: string | null
    }
    if (!res.ok || !data.clientSecret || !data.paymentIntentId) {
      setError(data.error ?? 'Payment could not start.')
      return null
    }
    if (data.amountCents !== amountCents) {
      setError('The price changed. Reload the page and try again.')
      return null
    }
    // The same hashed ID the server saved with this payment, so both Purchase events match.
    setExternalId(data.externalId, 'account')
    return { clientSecret: data.clientSecret, paymentIntentId: data.paymentIntentId }
  }

  async function payWithMethod(payer: Buyer, paymentMethodId: string, complete: (status: 'success' | 'fail') => void) {
    if (!stripe || busy.current) {
      complete('fail')
      return
    }
    busy.current = true
    setPending(true)
    setError(null)
    try {
      const data = await startIntent(payer)
      if (!data) {
        complete('fail')
        return
      }
      const result = await stripe.confirmPayment({
        clientSecret: data.clientSecret,
        confirmParams: {
          return_url: `${window.location.origin}/buy/success`,
          payment_method: paymentMethodId,
        },
        redirect: 'if_required',
      })
      if (result.error) {
        setError(result.error.message ?? 'Payment failed.')
        complete('fail')
        return
      }
      complete('success')
      const status = result.paymentIntent?.status
      if (status === 'succeeded' || status === 'processing') {
        const id = result.paymentIntent?.id ?? data.paymentIntentId
        recordPurchase(status, id)
        window.location.assign(ticketReturnPath(id, data.clientSecret))
        return
      }
      setError('Payment was not completed.')
    } catch {
      setError('Could not reach payment. Try again.')
      complete('fail')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  payWithMethodRef.current = payWithMethod

  async function pay(payer: Buyer, walletEvent?: StripeExpressCheckoutElementConfirmEvent) {
    if (!stripe || !elements || busy.current) return
    busy.current = true
    setPending(true)
    setError(null)
    try {
      const submitted = await elements.submit()
      if (submitted.error) {
        const message = submitted.error.message ?? 'Check the payment details and try again.'
        walletEvent?.paymentFailed({ reason: 'fail', message })
        setError(message)
        return
      }
      const data = await startIntent(payer)
      if (!data) {
        walletEvent?.paymentFailed({ reason: 'fail', message: 'Payment could not start.' })
        return
      }
      const result = await stripe.confirmPayment({
        elements,
        clientSecret: data.clientSecret,
        confirmParams: {
          return_url: `${window.location.origin}/buy/success`,
          payment_method_data: {
            billing_details: {
              name: `${payer.firstName} ${payer.lastName}`,
              email: payer.email,
              phone: payer.phone,
            },
          },
        },
        redirect: 'if_required',
      })
      if (result.error) {
        const message = result.error.message ?? 'Payment failed.'
        walletEvent?.paymentFailed({ reason: 'fail', message })
        setError(message)
        return
      }
      const status = result.paymentIntent?.status
      if (status === 'succeeded' || status === 'processing') {
        const id = result.paymentIntent?.id ?? data.paymentIntentId
        recordPurchase(status, id)
        window.location.assign(ticketReturnPath(id, data.clientSecret))
        return
      }
      setError('Payment was not completed.')
    } catch {
      walletEvent?.paymentFailed({ reason: 'fail', message: 'Payment could not start.' })
      setError('Could not reach payment. Try again.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  function onPay() {
    const attempt = paymentAttemptKind(choice, moreId)
    const gate = paymentContactGate(buyer, attempt)
    if (!gate.ok || !gate.buyer) {
      if (!gate.ok) onContactInvalid(gate.errors, gate.field)
      return
    }
    if (!agreed) {
      onNeedAgreement()
      return
    }
    if (checking) {
      setError('Payment is still loading.')
      return
    }
    if (attempt === 'wallet') {
      const googleFromMore = choice === 'more' && moreId === 'google_pay'
      if (!walletRequest.current || (googleFromMore && !googlePayAvailable)) {
        setError(googleFromMore ? 'Google Pay is not available on this device.' : 'Apple Pay could not open.')
        return
      }
      walletKind.current = googleFromMore ? 'google_pay' : 'apple_pay'
      trackPaymentMethod(googleFromMore ? 'google_pay' : 'apple_pay')
      try {
        walletRequest.current.show()
      } catch (err) {
        setError(err instanceof Error ? err.message : (googleFromMore ? 'Google Pay could not open.' : 'Apple Pay could not open.'))
      }
      return
    }
    void pay(gate.buyer)
  }

  const menu = checkoutPaymentMenu(wallet === 'apple_pay')
  const payingWithGoogle = choice === 'more' && moreId === 'google_pay'
  const methodLabel = checking
    ? checkingLabel
    : choice === 'more'
      ? (menu.more.find((item) => item.id === moreId)?.label ?? 'More')
      : choice === 'wallet' && wallet === 'apple_pay'
        ? 'Apple Pay'
        : 'Pay with card'
  const showCardForm = !checking && !payingWithGoogle && !(choice === 'wallet' && wallet === 'apple_pay')
  const methodOrder = choice === 'more' && moreId !== 'google_pay'
    ? [moreId, 'card', ...menu.more.map((item) => item.id).filter((id) => id !== moreId && id !== 'google_pay')]
    : ['card', ...CARD_PAYMENT_OPTIONS.paymentMethodOrder.filter((id) => id !== 'card' && id !== 'google_pay')]

  return (
    <div data-testid="embedded-checkout" className="mt-3">
      <p className="font-body text-xs text-white/45">Payment method</p>
      <button
        type="button"
        data-testid="payment-method"
        aria-expanded={menuOpen}
        onClick={() => {
          setMenuOpen((open) => {
            const next = !open
            setMoreExpanded(next && choice === 'more')
            return next
          })
        }}
        className="mt-1 flex h-11 w-full items-center justify-between gap-3 rounded-xl border border-white/15 px-3 text-left"
      >
        <span className="font-body text-sm text-white">{methodLabel}</span>
        {checking ? (
          <span className="h-3 w-12 animate-pulse rounded-full bg-white/30" aria-hidden />
        ) : (
          <ChevronDown size={16} className="text-white/50" aria-hidden />
        )}
      </button>
      {menuOpen && !checking ? (
        <div className="mt-1 overflow-hidden rounded-xl border border-white/15" data-testid="payment-method-menu">
          {menu.top.map((item) => item.id === 'more' ? (
            <button
              key={item.id}
              type="button"
              data-testid="payment-more"
              aria-expanded={moreExpanded}
              onClick={() => setMoreExpanded((open) => !open)}
              className="block w-full px-3 py-2 text-left font-body text-sm text-white/70"
            >
              {item.label}
            </button>
          ) : (
            <button
              key={item.id}
              type="button"
              data-testid={`payment-option-${item.id}`}
              onClick={() => {
                if (item.id === 'apple_pay') walletKind.current = 'apple_pay'
                setChoice(item.id === 'apple_pay' ? 'wallet' : 'card')
                setMenuOpen(false)
                trackPaymentMethod(item.id === 'apple_pay' ? 'apple_pay' : 'card')
              }}
              className="block w-full px-3 py-2 text-left font-body text-sm text-white"
            >
              {item.label}
            </button>
          ))}
          {moreExpanded ? menu.more.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`payment-more-${item.id}`}
              onClick={() => {
                if (item.id === 'google_pay') walletKind.current = 'google_pay'
                setMoreId(item.id)
                setChoice('more')
                setMenuOpen(false)
                setMoreExpanded(false)
                trackPaymentMethod(item.id)
              }}
              className="block w-full px-3 py-2 pl-6 text-left font-body text-sm text-white/80"
            >
              {item.label}
            </button>
          )) : null}
        </div>
      ) : null}
      {showCardForm ? (
        <div className="mt-2" data-testid="card-payment">
          <PaymentElement
            onChange={(event) => {
              if (event.value.type) trackPaymentMethod(event.value.type)
            }}
            options={{
              layout: { ...CARD_PAYMENT_OPTIONS.layout, visibleAccordionItemsCount: 1 },
              paymentMethodOrder: methodOrder,
              wallets: CARD_PAYMENT_OPTIONS.wallets,
              fields: {
                billingDetails: {
                  name: 'never',
                  email: 'never',
                  phone: 'never',
                  address: { country: 'never', postalCode: 'auto', state: 'never', city: 'never', line1: 'never', line2: 'never' },
                },
              },
            }}
          />
        </div>
      ) : null}
      {error ? <p className="mt-2 font-body text-sm text-gold" role="alert">{error}</p> : null}
      {payDock ? createPortal(
        <>
          <button
            type="button"
            data-testid="pay-total"
            onClick={onPay}
            disabled={pending || !agreed || !stripe || (showCardForm && !elements)}
            className="h-12 w-full rounded-full bg-[#CC0000] font-body text-base font-semibold text-white disabled:opacity-40"
          >
            {pending ? 'Paying…' : `Pay ${formatCents(amountCents, currency)}`}
          </button>
          <MarketingConsentNotice className="mt-2 text-center" />
        </>,
        payDock,
      ) : null}
    </div>
  )
}
