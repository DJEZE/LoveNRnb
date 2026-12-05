'use client'

import { FormEvent, useMemo, useRef, useState } from 'react'
import { Elements, ExpressCheckoutElement, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import { loadStripe, type Stripe, type StripeExpressCheckoutElementConfirmEvent } from '@stripe/stripe-js'
import { splitPersonName } from '@/lib/tickets/buyer'
import { formatCents } from '@/lib/tickets/money'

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
  onNeedAgreement,
}: {
  publishableKey: string
  amountCents: number
  currency: string
  items: Item[]
  agreed: boolean
  onNeedAgreement: () => void
}) {
  const stripePromise = useMemo(() => stripeFor(publishableKey), [publishableKey])
  const options = useMemo(() => ({
    mode: 'payment' as const,
    amount: amountCents,
    currency,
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
  agreed,
  onNeedAgreement,
}: {
  amountCents: number
  currency: string
  items: Item[]
  agreed: boolean
  onNeedAgreement: () => void
}) {
  const stripe = useStripe()
  const elements = useElements()
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wallets, setWallets] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState('')

  async function pay(buyer: Buyer, walletEvent?: StripeExpressCheckoutElementConfirmEvent) {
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
          firstName: buyer.firstName,
          lastName: buyer.lastName,
          email: buyer.email,
          phone: buyer.phone,
          gender: buyer.gender,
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
              name: `${buyer.firstName} ${buyer.lastName}`,
              email: buyer.email,
              phone: buyer.phone,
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
    await pay({
      firstName: split.firstName,
      lastName: split.lastName,
      email: emailAddress,
      phone: phoneNumber,
      gender: null,
    }, event)
  }

  function onCardSubmit(event: FormEvent) {
    event.preventDefault()
    if (!agreed) {
      onNeedAgreement()
      return
    }
    void pay({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      gender: gender || null,
    })
  }

  return (
    <div className="mt-4" data-testid="embedded-checkout">
      <div data-testid="express-checkout">
        <ExpressCheckoutElement
          options={{
            emailRequired: true,
            phoneNumberRequired: true,
            billingAddressRequired: true,
            buttonHeight: 48,
            buttonTheme: { applePay: 'white', googlePay: 'white' },
            buttonType: { applePay: 'buy', googlePay: 'buy' },
            layout: { maxColumns: 1, maxRows: 3, overflow: 'never' },
            paymentMethodOrder: ['apple_pay', 'google_pay', 'link'],
            paymentMethods: {
              applePay: 'always',
              googlePay: 'always',
              link: 'auto',
              paypal: 'never',
              amazonPay: 'never',
              klarna: 'never',
            },
            business: { name: 'LoveNRnB' },
          }}
          onReady={(event) => {
            const methods = event.availablePaymentMethods
            setWallets(Boolean(methods && (methods.applePay || methods.googlePay || methods.link)))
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
      </div>

      {wallets ? (
        <div className="my-4 flex items-center gap-3">
          <span className="h-px flex-1 bg-white/15" />
          <span className="font-body text-[10px] uppercase tracking-[0.16em] text-white/40">or pay with card</span>
          <span className="h-px flex-1 bg-white/15" />
        </div>
      ) : (
        <p className="mb-3 mt-4 font-body text-xs uppercase tracking-[0.16em] text-white/50">Pay with card</p>
      )}

      <form onSubmit={onCardSubmit}>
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
        <div className="mt-3" data-testid="card-payment">
          <PaymentElement
            options={{
              layout: 'tabs',
              wallets: { applePay: 'never', googlePay: 'never', link: 'never' },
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
    </div>
  )
}
