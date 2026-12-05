'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { Elements, ExpressCheckoutElement, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import { loadStripe, type Stripe, type StripeExpressCheckoutElementConfirmEvent } from '@stripe/stripe-js'
import { buyerForPayment } from '@/lib/tickets/buyer'
import { formatCents } from '@/lib/tickets/money'
import { CARD_PAYMENT_OPTIONS, expressCheckoutOptions, uaFamily } from '@/lib/tickets/wallet-ui'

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
  onNeedAgreement,
}: {
  publishableKey: string
  amountCents: number
  currency: string
  items: Item[]
  buyer: Buyer
  agreed: boolean
  onNeedAgreement: () => void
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
        onNeedAgreement={onNeedAgreement}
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
  onNeedAgreement,
}: {
  amountCents: number
  currency: string
  items: Item[]
  buyer: Buyer
  agreed: boolean
  onNeedAgreement: () => void
}) {
  const stripe = useStripe()
  const elements = useElements()
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wallets, setWallets] = useState<boolean | null>(null)
  const [inView, setInView] = useState(false)
  const walletSlot = useRef<HTMLDivElement>(null)
  const reported = useRef(false)

  useEffect(() => {
    const node = walletSlot.current
    if (!node) return
    const mark = () => {
      const box = node.getBoundingClientRect()
      if (box.width >= 48 && box.bottom > 0 && box.top < window.innerHeight) setInView(true)
    }
    mark()
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting && entry.intersectionRect.width >= 48)) setInView(true)
    }, { threshold: [0.01, 0.5, 1] })
    observer.observe(node)
    window.addEventListener('resize', mark)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', mark)
    }
  }, [])

  function reportWallets(methods: { applePay?: boolean; googlePay?: boolean; link?: boolean } | undefined, kind: 'wallet_availability' | 'load_error', message?: string) {
    const applePay = methods?.applePay === true
    const googlePay = methods?.googlePay === true
    const link = methods?.link === true
    if (kind === 'wallet_availability') setWallets(applePay || googlePay || link)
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
  const walletOptions = useMemo(
    () => expressCheckoutOptions(typeof navigator === 'undefined' ? '' : navigator.userAgent),
    [],
  )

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
        const message = data.error ?? 'Payment could not start.'
        walletEvent?.paymentFailed({ reason: 'fail', message })
        setError(message)
        return
      }
      if (data.amountCents !== amountCents) {
        const message = 'The price changed. Reload the page and try again.'
        walletEvent?.paymentFailed({ reason: 'fail', message })
        setError(message)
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

  async function onWalletConfirm(event: StripeExpressCheckoutElementConfirmEvent) {
    if (!agreed) {
      event.paymentFailed({ reason: 'fail', message: 'Agree to the terms to pay.' })
      onNeedAgreement()
      return
    }
    const chosen = buyerForPayment(buyer, {
      name: event.billingDetails?.name,
      email: event.billingDetails?.email,
      phone: event.billingDetails?.phone,
    })
    if (!chosen.ok) {
      event.paymentFailed({ reason: 'fail', message: chosen.error })
      setError(chosen.error)
      return
    }
    await pay(chosen.buyer, event)
  }

  function onCardSubmit(event: FormEvent) {
    event.preventDefault()
    if (!agreed) {
      onNeedAgreement()
      return
    }
    const chosen = buyerForPayment(buyer)
    if (!chosen.ok) {
      setError(chosen.error)
      return
    }
    void pay(chosen.buyer)
  }

  return (
    <div data-testid="embedded-checkout">
      <div
        ref={walletSlot}
        data-testid="express-checkout"
        className={wallets === false ? 'h-0 overflow-hidden' : 'min-h-12 w-full'}
      >
        {inView ? (
          <ExpressCheckoutElement
            options={walletOptions}
            onReady={(event) => {
              if (!event.availablePaymentMethods) return
              setWallets(Boolean(
                event.availablePaymentMethods.applePay
                || event.availablePaymentMethods.googlePay
                || event.availablePaymentMethods.link,
              ))
            }}
            onAvailablePaymentMethodsChange={(event) => {
              const methods = event.paymentMethods
              reportWallets(methods ? {
                applePay: methods.applePay?.available,
                googlePay: methods.googlePay?.available,
                link: methods.link?.available,
              } : undefined, 'wallet_availability')
            }}
            onLoadError={(event) => {
              reportWallets(undefined, 'load_error', event.error?.message)
              setError(event.error?.message ?? 'Apple Pay could not load.')
            }}
            onClick={(event) => {
              if (!agreed) {
                event.reject()
                onNeedAgreement()
                return
              }
              if (busy.current) {
                event.reject()
                return
              }
              event.resolve()
            }}
            onConfirm={(event) => onWalletConfirm(event)}
          />
        ) : null}
      </div>

      {wallets !== false ? (
        <p className="mb-2 mt-2 text-center font-body text-[11px] uppercase tracking-[0.14em] text-white/40">or pay with card</p>
      ) : null}

      <div data-testid="card-payment">
        <PaymentElement
          options={{
            layout: CARD_PAYMENT_OPTIONS.layout,
            paymentMethodOrder: CARD_PAYMENT_OPTIONS.paymentMethodOrder,
            wallets: CARD_PAYMENT_OPTIONS.wallets,
            fields: {
              billingDetails: {
                name: 'never',
                email: 'never',
                phone: 'never',
                address: {
                  country: 'never',
                  postalCode: 'auto',
                  state: 'never',
                  city: 'never',
                  line1: 'never',
                  line2: 'never',
                },
              },
            },
          }}
        />
      </div>

      <form onSubmit={onCardSubmit}>
        {error ? <p className="mt-2 font-body text-sm text-gold" role="alert">{error}</p> : null}
        <button
          type="submit"
          data-testid="pay-with-card"
          disabled={pending || !agreed || !stripe || !elements}
          className="mt-3 h-11 w-full rounded-full bg-[#CC0000] font-body text-sm font-semibold text-white disabled:opacity-40"
        >
          {pending ? 'Paying…' : `Pay ${formatCents(amountCents, currency)}`}
        </button>
      </form>
    </div>
  )
}
