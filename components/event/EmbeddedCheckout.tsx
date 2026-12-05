'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import { loadStripe, type PaymentRequest, type Stripe, type StripeExpressCheckoutElementConfirmEvent } from '@stripe/stripe-js'
import { ChevronDown } from 'lucide-react'
import { buyerForPayment } from '@/lib/tickets/buyer'
import {
  checkoutBillingDetails,
  checkoutErrorTarget,
  paymentAttemptKind,
  paymentContactGate,
  type CheckoutField,
  type CheckoutFieldErrors,
} from '@/lib/tickets/checkout-fields'
import { formatCents } from '@/lib/tickets/money'
import { CARD_PAYMENT_OPTIONS, MORE_PAYMENT_METHODS, uaFamily, WALLET_PAYER_REQUEST, walletCheckingLabel } from '@/lib/tickets/wallet-ui'

const stripeCache = new Map<string, Promise<Stripe | null>>()

function stripeFor(publishableKey: string) {
  const cached = stripeCache.get(publishableKey)
  if (cached) return cached
  const created = loadStripe(publishableKey)
  stripeCache.set(publishableKey, created)
  return created
}

type Item = { ticketTypeId: string; quantity: number }

type Buyer = {
  firstName: string
  lastName: string
  email: string
  phone: string
  gender: string | null
}

export function EmbeddedCheckout({
  publishableKey,
  amountCents,
  currency,
  items,
  buyer,
  agreed,
  payDock,
  onNeedAgreement,
  onContactInvalid,
  onBuyer,
}: {
  publishableKey: string
  amountCents: number
  currency: string
  items: Item[]
  buyer: Buyer
  agreed: boolean
  payDock: HTMLElement | null
  onNeedAgreement: () => void
  onContactInvalid: (errors: CheckoutFieldErrors, field: CheckoutField) => void
  onBuyer?: (buyer: Buyer) => void
}) {
  const stripePromise = useMemo(() => stripeFor(publishableKey), [publishableKey])
  const options = useMemo(() => ({
    mode: 'payment' as const,
    amount: amountCents,
    currency: currency.toLowerCase(),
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
  }), [amountCents, currency])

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
        onContactInvalid={onContactInvalid}
        onBuyer={onBuyer}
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
  onContactInvalid,
  onBuyer,
}: {
  amountCents: number
  currency: string
  items: Item[]
  buyer: Buyer
  agreed: boolean
  payDock: HTMLElement | null
  onNeedAgreement: () => void
  onContactInvalid: (errors: CheckoutFieldErrors, field: CheckoutField) => void
  onBuyer?: (buyer: Buyer) => void
}) {
  const stripe = useStripe()
  const elements = useElements()
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(true)
  const [wallet, setWallet] = useState<'apple_pay' | 'google_pay' | null>(null)
  const [googlePayAvailable, setGooglePayAvailable] = useState(false)
  const [choice, setChoice] = useState<'wallet' | 'card' | 'more'>('wallet')
  const [moreId, setMoreId] = useState<string>('cashapp')
  const [menu, setMenu] = useState(false)
  const walletRequest = useRef<PaymentRequest | null>(null)
  const reported = useRef(false)
  const buyerRef = useRef(buyer)
  const onBuyerRef = useRef(onBuyer)
  const onContactInvalidRef = useRef(onContactInvalid)
  const payWithMethodRef = useRef<(payer: Buyer, paymentMethodId: string, complete: (status: 'success' | 'fail') => void) => void>(() => {})
  buyerRef.current = buyer
  onBuyerRef.current = onBuyer
  onContactInvalidRef.current = onContactInvalid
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
      const billing = event.paymentMethod?.billing_details
      const chosen = buyerForPayment(buyerRef.current, {
        name: event.payerName || billing?.name,
        email: event.payerEmail || billing?.email,
        phone: event.payerPhone || billing?.phone,
      })
      if (!chosen.ok) {
        event.complete('fail')
        const target = checkoutErrorTarget(chosen.error)
        onContactInvalidRef.current(target.errors, target.field)
        return
      }
      onBuyerRef.current?.(chosen.buyer)
      payWithMethodRef.current(chosen.buyer, event.paymentMethod.id, (status) => event.complete(status))
    })
    request.canMakePayment().then((result) => {
      if (cancelled) return
      const applePay = result?.applePay === true
      const googlePay = result?.googlePay === true
      reportWallets({ applePay, googlePay, link: false }, 'wallet_availability')
      setGooglePayAvailable(googlePay)
      if (applePay || googlePay) {
        walletRequest.current = request
        setWallet(applePay ? 'apple_pay' : 'google_pay')
        setChoice('wallet')
      } else {
        walletRequest.current = null
        setWallet(null)
        setChoice('card')
      }
      setChecking(false)
    }).catch((err: unknown) => {
      if (cancelled) return
      reportWallets(undefined, 'load_error', err instanceof Error ? err.message : 'wallet unavailable')
      setGooglePayAvailable(false)
      setWallet(null)
      setChoice('card')
      setChecking(false)
    })
    return () => { cancelled = true }
  }, [stripe, amountCents, currency])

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
      }),
    })
    const data = await res.json().catch(() => ({})) as {
      error?: string
      clientSecret?: string
      paymentIntentId?: string
      amountCents?: number
    }
    if (!res.ok || !data.clientSecret || !data.paymentIntentId) {
      setError(data.error ?? 'Payment could not start.')
      return null
    }
    if (data.amountCents !== amountCents) {
      setError('The price changed. Reload the page and try again.')
      return null
    }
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
        window.location.assign(`/buy/success?payment_intent=${encodeURIComponent(id)}`)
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
    const gate = paymentContactGate(payer, 'confirm')
    if (!gate.ok || !gate.buyer) {
      const message = gate.ok ? 'Enter a first name.' : (gate.errors[gate.field] ?? 'Check your details and try again.')
      walletEvent?.paymentFailed({ reason: 'fail', message })
      if (!gate.ok) onContactInvalid(gate.errors, gate.field)
      return
    }
    if (!stripe || !elements || busy.current) return
    const confirmed = gate.buyer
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
      const data = await startIntent(confirmed)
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
            billing_details: checkoutBillingDetails(confirmed),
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
        window.location.assign(`/buy/success?payment_intent=${encodeURIComponent(id)}`)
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
    if (checking) {
      const early = paymentContactGate(buyer, 'wallet')
      if (!early.ok) {
        onContactInvalid(early.errors, early.field)
        return
      }
      setError('Payment is still loading.')
      return
    }
    const attempt = paymentAttemptKind(choice, moreId)
    const gate = paymentContactGate(buyer, attempt)
    if (!gate.ok) {
      onContactInvalid(gate.errors, gate.field)
      return
    }
    if (!agreed) {
      onNeedAgreement()
      return
    }
    if (attempt === 'wallet') {
      if (!walletRequest.current || (choice === 'more' && !googlePayAvailable)) {
        setError(choice === 'more' ? 'Google Pay is not available on this device.' : 'That wallet is not available on this device.')
        return
      }
      try {
        walletRequest.current.show()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The wallet could not open.')
      }
      return
    }
    if (!gate.buyer || !stripe || !elements) {
      setError('Payment is still loading.')
      return
    }
    void pay(gate.buyer)
  }

  const moreMethods = MORE_PAYMENT_METHODS
  const methodLabel = checking
    ? checkingLabel
    : choice === 'card' || !wallet
      ? 'Pay with card'
      : choice === 'more'
        ? (moreMethods.find((item) => item.id === moreId)?.label ?? 'More')
        : wallet === 'google_pay' ? 'Google Pay' : 'Apple Pay'
  const showCardForm = !checking && (choice === 'card' || (choice === 'more' && moreId !== 'google_pay') || !wallet)
  const methodOrder = choice === 'more'
    ? [moreId, 'card', ...moreMethods.map((item) => item.id).filter((id) => id !== moreId && id !== 'google_pay')]
    : ['card', ...CARD_PAYMENT_OPTIONS.paymentMethodOrder.filter((id) => id !== 'card' && id !== 'google_pay')]

  return (
    <div data-testid="embedded-checkout" className="mt-3">
      <p className="font-body text-xs text-white/45">Payment method</p>
      <button
        type="button"
        data-testid="payment-method"
        aria-expanded={menu}
        onClick={() => setMenu((open) => !open)}
        className="mt-1 flex h-11 w-full items-center justify-between gap-3 rounded-xl border border-white/15 px-3 text-left"
      >
        <span className="font-body text-sm text-white">{methodLabel}</span>
        {checking ? (
          <span className="h-3 w-12 animate-pulse rounded-full bg-white/30" aria-hidden />
        ) : (
          <ChevronDown size={16} className="text-white/50" aria-hidden />
        )}
      </button>
      {menu && !checking ? (
        <div className="mt-1 overflow-hidden rounded-xl border border-white/15">
          {wallet ? (
            <button type="button" onClick={() => { setChoice('wallet'); setMenu(false) }} className="block w-full px-3 py-2 text-left font-body text-sm text-white">
              {wallet === 'google_pay' ? 'Google Pay' : 'Apple Pay'}
            </button>
          ) : null}
          <button type="button" onClick={() => { setChoice('card'); setMenu(false) }} className="block w-full px-3 py-2 text-left font-body text-sm text-white">
            Pay with card
          </button>
          <button type="button" data-testid="payment-more" onClick={() => { setChoice('more'); setMenu(true) }} className="block w-full px-3 py-2 text-left font-body text-sm text-white/70">
            More
          </button>
          {choice === 'more' ? moreMethods.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { setMoreId(item.id); setChoice('more'); setMenu(false) }}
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
        <button
          type="button"
          data-testid="pay-total"
          onClick={onPay}
          disabled={pending}
          className="h-12 w-full rounded-full bg-[#CC0000] font-body text-base font-semibold text-white disabled:opacity-40"
        >
          {pending ? 'Paying…' : `Pay ${formatCents(amountCents, currency)}`}
        </button>,
        payDock,
      ) : null}
    </div>
  )
}
