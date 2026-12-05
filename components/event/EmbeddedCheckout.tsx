'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { Elements, ExpressCheckoutElement, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import { loadStripe, type Stripe, type StripeElements, type StripeExpressCheckoutElementConfirmEvent } from '@stripe/stripe-js'
import { splitPersonName } from '@/lib/tickets/buyer'
import { formatCents } from '@/lib/tickets/money'
import { CARD_PAYMENT_OPTIONS, EXPRESS_CHECKOUT_OPTIONS, uaFamily } from '@/lib/tickets/wallet-ui'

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
  agreed,
  onAgreedChange,
  onNeedAgreement,
}: {
  publishableKey: string
  amountCents: number
  currency: string
  items: Item[]
  agreed: boolean
  onAgreedChange: (agreed: boolean) => void
  onNeedAgreement: () => void
}) {
  const stripePromise = useMemo(() => stripeFor(publishableKey), [publishableKey])
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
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
    <div data-testid="embedded-checkout">
      {/* Separate Elements groups so Google Pay can sit in the Payment Element.
          One shared group would keep every wallet on the Express Checkout button. */}
      <Elements stripe={stripePromise} options={options}>
        <WalletCheckout
          amountCents={amountCents}
          items={items}
          agreed={agreed}
          busy={busy}
          setPending={setPending}
          onNeedAgreement={onNeedAgreement}
        />
      </Elements>

      <label className="mt-3 flex items-start gap-3">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => onAgreedChange(event.target.checked)}
          className="mt-0.5 h-4 w-4 accent-gold"
        />
        <span className="font-body text-xs leading-relaxed text-white/60">
          I agree to the{' '}
          <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-white underline">Terms</a>
          {' '}and{' '}
          <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="text-white underline">Refund Policy</a>
          . All sales are final unless we cancel or postpone.
        </span>
      </label>

      <Elements stripe={stripePromise} options={options}>
        <CardCheckout
          amountCents={amountCents}
          currency={currency}
          items={items}
          agreed={agreed}
          busy={busy}
          pending={pending}
          setPending={setPending}
          onNeedAgreement={onNeedAgreement}
        />
      </Elements>
    </div>
  )
}

async function runPayment(input: {
  stripe: Stripe
  elements: StripeElements
  amountCents: number
  items: Item[]
  buyer: Buyer
  walletEvent?: StripeExpressCheckoutElementConfirmEvent
  setError: (message: string | null) => void
}) {
  const submitted = await input.elements.submit()
  if (submitted.error) {
    const message = submitted.error.message ?? 'Check the payment details and try again.'
    input.walletEvent?.paymentFailed({ reason: 'fail', message })
    input.setError(message)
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
      items: input.items,
      firstName: input.buyer.firstName,
      lastName: input.buyer.lastName,
      email: input.buyer.email,
      phone: input.buyer.phone,
      gender: input.buyer.gender,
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
    input.walletEvent?.paymentFailed({ reason: 'fail', message })
    input.setError(message)
    return
  }
  if (data.amountCents !== input.amountCents) {
    const message = 'The price changed. Reload the page and try again.'
    input.walletEvent?.paymentFailed({ reason: 'fail', message })
    input.setError(message)
    return
  }
  const result = await input.stripe.confirmPayment({
    elements: input.elements,
    clientSecret: data.clientSecret,
    confirmParams: {
      return_url: `${window.location.origin}/buy/success`,
      payment_method_data: {
        billing_details: {
          name: `${input.buyer.firstName} ${input.buyer.lastName}`,
          email: input.buyer.email,
          phone: input.buyer.phone,
        },
      },
    },
    redirect: 'if_required',
  })
  if (result.error) {
    const message = result.error.message ?? 'Payment failed.'
    input.walletEvent?.paymentFailed({ reason: 'fail', message })
    input.setError(message)
    return
  }
  const status = result.paymentIntent?.status
  if (status === 'succeeded' || status === 'processing') {
    const id = result.paymentIntent?.id ?? data.paymentIntentId
    window.location.assign(`/buy/success?payment_intent=${encodeURIComponent(id)}`)
    return
  }
  input.setError('Payment was not completed.')
}

function WalletCheckout({
  amountCents,
  items,
  agreed,
  busy,
  setPending,
  onNeedAgreement,
}: {
  amountCents: number
  items: Item[]
  agreed: boolean
  busy: { current: boolean }
  setPending: (pending: boolean) => void
  onNeedAgreement: () => void
}) {
  const stripe = useStripe()
  const elements = useElements()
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
  async function onWalletConfirm(event: StripeExpressCheckoutElementConfirmEvent) {
    if (!agreed) {
      event.paymentFailed({ reason: 'fail', message: 'Agree to the terms to pay.' })
      onNeedAgreement()
      return
    }
    const name = event.billingDetails?.name?.trim() ?? ''
    const emailAddress = event.billingDetails?.email?.trim() ?? ''
    const phoneNumber = event.billingDetails?.phone?.trim() ?? ''
    const split = splitPersonName(name)
    if (!split.firstName || !split.lastName || !emailAddress || !phoneNumber) {
      const message = 'The wallet needs a first and last name, email, and phone. Pay with card instead.'
      event.paymentFailed({ reason: 'fail', message })
      setError(message)
      return
    }
    if (!stripe || !elements || busy.current) {
      event.paymentFailed({ reason: 'fail', message: 'Payment could not start.' })
      return
    }
    busy.current = true
    setPending(true)
    setError(null)
    try {
      await runPayment({
        stripe,
        elements,
        amountCents,
        items,
        buyer: {
          firstName: split.firstName,
          lastName: split.lastName,
          email: emailAddress,
          phone: phoneNumber,
          gender: null,
        },
        walletEvent: event,
        setError,
      })
    } catch {
      event.paymentFailed({ reason: 'fail', message: 'Payment could not start.' })
      setError('Could not reach payment. Try again.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return (
    <>
      <div
        ref={walletSlot}
        data-testid="express-checkout"
        className={wallets === false ? 'h-0 overflow-hidden' : 'min-h-12 w-full'}
      >
        {inView ? (
          <ExpressCheckoutElement
            options={EXPRESS_CHECKOUT_OPTIONS}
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
      {error ? <p className="mt-3 font-body text-sm text-gold" role="alert">{error}</p> : null}
    </>
  )
}

function CardCheckout({
  amountCents,
  currency,
  items,
  agreed,
  busy,
  pending,
  setPending,
  onNeedAgreement,
}: {
  amountCents: number
  currency: string
  items: Item[]
  agreed: boolean
  busy: { current: boolean }
  pending: boolean
  setPending: (pending: boolean) => void
  onNeedAgreement: () => void
}) {
  const stripe = useStripe()
  const elements = useElements()
  const [error, setError] = useState<string | null>(null)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState('')

  function onCardSubmit(event: FormEvent) {
    event.preventDefault()
    if (!agreed) {
      onNeedAgreement()
      return
    }
    if (!stripe || !elements || busy.current) return
    busy.current = true
    setPending(true)
    setError(null)
    void runPayment({
      stripe,
      elements,
      amountCents,
      items,
      buyer: {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        gender: gender || null,
      },
      setError,
    }).catch(() => {
      setError('Could not reach payment. Try again.')
    }).finally(() => {
      busy.current = false
      setPending(false)
    })
  }

  return (
    <>
      <div className="mt-3" data-testid="card-payment">
        <PaymentElement
          options={{
            layout: CARD_PAYMENT_OPTIONS.layout,
            paymentMethodOrder: CARD_PAYMENT_OPTIONS.paymentMethodOrder,
            wallets: CARD_PAYMENT_OPTIONS.wallets,
            walletOptions: CARD_PAYMENT_OPTIONS.walletOptions,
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

      <form onSubmit={onCardSubmit} className="mt-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            required
            autoComplete="given-name"
            placeholder="First name"
            aria-label="First name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            className="h-10 border border-white/15 bg-black px-3 font-body text-sm text-white placeholder:text-white/30"
          />
          <input
            required
            autoComplete="family-name"
            placeholder="Last name"
            aria-label="Last name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            className="h-10 border border-white/15 bg-black px-3 font-body text-sm text-white placeholder:text-white/30"
          />
          <input
            required
            type="email"
            autoComplete="email"
            placeholder="Email"
            aria-label="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-10 border border-white/15 bg-black px-3 font-body text-sm text-white placeholder:text-white/30 sm:col-span-2"
          />
          <input
            required
            type="tel"
            autoComplete="tel"
            placeholder="Phone"
            aria-label="Phone"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="h-10 border border-white/15 bg-black px-3 font-body text-sm text-white placeholder:text-white/30 sm:col-span-2"
          />
          <select
            value={gender}
            onChange={(event) => setGender(event.target.value)}
            aria-label="Gender"
            className="h-10 border border-white/15 bg-black px-3 font-body text-sm text-white sm:col-span-2"
          >
            <option value="">Gender (optional)</option>
            <option value="FEMALE">Female</option>
            <option value="MALE">Male</option>
            <option value="NON_BINARY">Non-binary</option>
            <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
          </select>
        </div>
        {error ? <p className="mt-3 font-body text-sm text-gold" role="alert">{error}</p> : null}
        <button
          type="submit"
          data-testid="pay-with-card"
          disabled={pending || !agreed || !stripe || !elements}
          className="mt-4 h-12 w-full bg-gold font-body text-sm font-semibold uppercase tracking-[0.16em] text-white disabled:opacity-40"
        >
          {pending ? 'Paying…' : `Pay with card ${formatCents(amountCents, currency)}`}
        </button>
      </form>
    </>
  )
}
