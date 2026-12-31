'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, InputHTMLAttributes, KeyboardEvent } from 'react'
import { ArrowLeft, ChevronDown, ChevronUp, ShoppingCart } from 'lucide-react'
import type { PublicTier } from '@/lib/tickets/catalog'
import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { parsePublicCheckout, requireCheckoutGender } from '@/lib/tickets/buyer'
import { paymentContactGate, type CheckoutField, type CheckoutFieldErrors } from '@/lib/tickets/checkout-fields'
import { blockedEmailTldMessage, suggestEmail } from '@/lib/tickets/email-typo'
import { feeUnitsPerPurchase, ticketsInBundle } from '@/lib/tickets/bundle'
import { groupFromLabel, initialCollapsedGroups, publicSheetSections } from '@/lib/tickets/sheet-groups'
import { purchaseAdmissions } from '@/lib/meta/admissions'
import { addToCartFigures } from '@/lib/meta/cart'
import { browserSourceDomain, type MetaBrandParams } from '@/lib/meta/brand-params'
import { continueBlockReason, quoteMatchesIssuedTickets, selectionIsFree, selectionLines, selectionTotals, stepBundleTickets, ticketButtonLabel } from '@/lib/tickets/sheet-quantity'
import { GenderField } from '@/components/tickets/GenderField'
import { MarketingConsentNotice } from '@/components/legal/MarketingConsentNotice'
import { formatCents } from '@/lib/tickets/money'
import { tierSaleLabel, tierSaleState } from '@/lib/tickets/offer'
import { centsToDollars, purchaseEventId, readBrowserMetaCookies, takePurchaseSlot } from '@/lib/meta/events'
import { setAdvancedMatching, setExternalId, trackAddToCart, trackInitiateCheckout, trackPurchase } from '@/lib/meta/pixel'
import { ticketReturnPath } from '@/lib/tickets/return-path'

const EmbeddedCheckout = dynamic(
  () => import('./EmbeddedCheckout').then((mod) => mod.EmbeddedCheckout),
  { ssr: false, loading: () => <p className="mt-2 font-body text-sm text-white/50">Loading payment…</p> },
)

/** Embedded wallet/card when the publishable key is set. Hosted Checkout otherwise, so buying still works before that key exists. */
export function paymentSurface(input: {
  allowEmbedded: boolean
  publishableKey: string
  totalCents: number | null
  quoteReady: boolean
}): 'embedded' | 'hosted' | 'pricing' {
  if (!input.allowEmbedded || !input.publishableKey.trim()) return 'hosted'
  if (!input.quoteReady || input.totalCents == null) return 'pricing'
  if (input.totalCents < 50) return 'hosted'
  return 'embedded'
}

type FeeQuote = {
  subtotalCents: number
  feeCents: number
  totalCents: number
  ticketCount: number
  currency: string
}

const fieldClass = 'h-9 w-full border bg-black px-3 font-body text-sm text-white placeholder:text-white/30'

function buyerInputClass(invalid: boolean) {
  return `${fieldClass} ${invalid ? 'border-gold' : 'border-white/15'}`
}

function TierCard({
  tier,
  qty,
  onChange,
}: {
  tier: PublicTier
  qty: number
  onChange: (qty: number) => void
}) {
  const state = tierSaleState(tier)
  const label = tierSaleLabel(state)
  const size = ticketsInBundle(tier)
  const maxPurchases = tier.onSale ? Math.min(tier.selectable, tier.maxPerOrder) : 0
  const maxTickets = maxPurchases * size
  const canAdd = (state === 'available' || state === 'limited') && maxPurchases > 0
  const limits = { minPurchases: tier.minPerOrder, maxPurchases }
  const pack = buyerFeeQuote(tier.priceCents, feeUnitsPerPurchase(tier))

  function add() {
    if (!canAdd) return
    onChange(stepBundleTickets(qty, size, 'add', limits))
  }

  function remove() {
    onChange(stepBundleTickets(qty, size, 'remove', limits))
  }

  return (
    <div className={`rounded-xl border border-white/10 bg-white/[0.04] p-3 ${canAdd ? '' : 'opacity-60'}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 font-body text-sm text-white">{tier.name}</p>
        {canAdd ? (
          qty > 0 ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={remove}
                aria-label={`Remove ${size} ${tier.name} ${size === 1 ? 'ticket' : 'tickets'}`}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-lg text-black"
              >
                −
              </button>
              <span data-testid={`qty-${tier.id}`} className="w-6 text-center font-body text-sm font-semibold tabular-nums text-white">{qty}</span>
              <button
                type="button"
                onClick={add}
                disabled={qty >= maxTickets}
                aria-label={`Add ${size} ${tier.name} ${size === 1 ? 'ticket' : 'tickets'}`}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-lg font-semibold text-black disabled:opacity-30"
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={add}
              aria-label={`Add ${tier.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-lg font-semibold text-black"
            >
              +
            </button>
          )
        ) : (
          <span className="shrink-0 font-body text-xs text-white/40">{label}</span>
        )}
      </div>
      <div className="my-3 border-t border-white/10" />
      <p className="font-body text-sm text-white" data-testid={`all-in-${tier.id}`}>
        {pack.totalCents === 0 ? 'Free' : (
          <>
            {formatCents(pack.totalCents, tier.currency)}
            <span className="text-white/45"> incl. {formatCents(pack.feeCents, tier.currency)} fees</span>
          </>
        )}
      </p>
      {size > 1 ? (
        <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 font-body text-[11px] text-white/70" data-testid={`pack-${tier.id}`}>
          <ShoppingCart size={12} aria-hidden />
          {size} pack
        </p>
      ) : null}
      {tier.entryNote ? <p className="mt-2 font-body text-xs text-gold" data-testid={`entry-${tier.id}`}>{tier.entryNote}</p> : null}
      {tier.description ? <p className="mt-2 font-body text-xs text-white/45">{tier.description}</p> : null}
      {!tier.onSale && tier.reason ? <p className="mt-2 font-body text-xs text-white/40">{tier.reason}</p> : null}
    </div>
  )
}

function TierGroups({
  tiers,
  groups,
  quantities,
  onChange,
}: {
  tiers: PublicTier[]
  groups: { id: string; name: string; tiers: PublicTier[] }[]
  quantities: Record<string, number>
  onChange: (id: string, qty: number) => void
}) {
  const sections = publicSheetSections({ groups, tiers })
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => initialCollapsedGroups(sections))

  if (sections.length === 0) {
    return <p className="py-6 font-body text-sm text-white/50">No public tickets are on sale.</p>
  }

  return (
    <div className="space-y-3">
      {sections.map((group) => {
        // Tickets that are not in a group stand on their own, with no group bubble around them.
        if (group.id === 'tickets') {
          return (
            <div key={group.id} className="space-y-2">
              {group.tiers.map((tier) => (
                <TierCard
                  key={tier.id}
                  tier={tier}
                  qty={quantities[tier.id] ?? 0}
                  onChange={(qty) => onChange(tier.id, qty)}
                />
              ))}
            </div>
          )
        }
        const open = collapsed[group.id] === false
        const fromLabel = groupFromLabel(group.tiers, group.tiers[0]?.currency ?? 'usd')
        return (
          <section key={group.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setCollapsed((current) => ({ ...current, [group.id]: open }))}
              className="flex w-full items-center gap-3 text-left"
            >
              <span className="min-w-0 font-body text-sm text-white">
                {group.label}
                <span className="ml-2 text-white/45" aria-label={`${group.tiers.length} ticket types`}>{group.tiers.length}</span>
              </span>
              {fromLabel ? (
                <span className="ml-auto shrink-0 font-body text-xs text-white/50" data-testid={`group-from-${group.id}`}>{fromLabel}</span>
              ) : <span className="ml-auto" />}
              {open ? <ChevronUp size={18} className="shrink-0 text-white/50" aria-hidden /> : <ChevronDown size={18} className="shrink-0 text-white/50" aria-hidden />}
            </button>
            {open ? (
              <div className="mt-3 space-y-2">
                {group.tiers.map((tier) => (
                  <TierCard
                    key={tier.id}
                    tier={tier}
                    qty={quantities[tier.id] ?? 0}
                    onChange={(qty) => onChange(tier.id, qty)}
                  />
                ))}
              </div>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}

function BuyerField({
  field,
  error,
  hint,
  suggestion,
  onUseSuggestion,
  className,
  ...props
}: {
  field: CheckoutField
  error?: string
  hint?: string
  suggestion?: string | null
  onUseSuggestion?: (value: string) => void
  className?: string
} & InputHTMLAttributes<HTMLInputElement>) {
  const inputRef = useRef<HTMLInputElement>(null)
  const errorId = `${field}-error`
  const hintId = `${field}-hint`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')
  return (
    <div className={className ? `min-w-0 ${className}` : 'min-w-0'}>
      <input
        {...props}
        ref={inputRef}
        id={`${field}-input`}
        required
        data-checkout-field={field}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={buyerInputClass(Boolean(error))}
      />
      {hint ? (
        <p id={hintId} data-testid={`${field}-hint`} className="mt-1 font-body text-xs text-white/45">{hint}</p>
      ) : null}
      {suggestion && onUseSuggestion ? (
        <button
          type="button"
          data-testid={`${field}-suggestion`}
          onClick={() => {
            onUseSuggestion(suggestion)
            inputRef.current?.focus()
          }}
          className="mt-0.5 block text-left font-body text-xs text-white/80 underline decoration-white/40 underline-offset-2"
        >
          did you mean {suggestion}?
        </button>
      ) : null}
      {error ? <p id={errorId} className="mt-1 font-body text-xs text-gold" role="alert">{error}</p> : null}
    </div>
  )
}

function BuyerFields({
  firstName,
  lastName,
  email,
  phone,
  errors,
  onFirstName,
  onLastName,
  onEmail,
  onPhone,
}: {
  firstName: string
  lastName: string
  email: string
  phone: string
  errors: CheckoutFieldErrors
  onFirstName: (value: string) => void
  onLastName: (value: string) => void
  onEmail: (value: string) => void
  onPhone: (value: string) => void
}) {
  const suggestion = suggestEmail(email)
  const emailError = errors.email ?? blockedEmailTldMessage(email) ?? undefined
  return (
    <div className="mt-3 grid grid-cols-2 gap-1.5" data-testid="buyer-fields">
      <BuyerField field="firstName" error={errors.firstName} autoComplete="given-name" placeholder="First name" aria-label="First name" value={firstName} onChange={(event) => onFirstName(event.target.value)} />
      <BuyerField field="lastName" error={errors.lastName} autoComplete="family-name" placeholder="Last name" aria-label="Last name" value={lastName} onChange={(event) => onLastName(event.target.value)} />
      <BuyerField field="email" error={emailError} hint="your tickets are sent here" suggestion={suggestion} onUseSuggestion={onEmail} className="col-span-2" type="email" inputMode="email" autoComplete="email" placeholder="Email" aria-label="Email" value={email} onChange={(event) => onEmail(event.target.value)} />
      <BuyerField field="phone" error={errors.phone} className="col-span-2" type="tel" inputMode="tel" autoComplete="tel" placeholder="Phone" aria-label="Phone" value={phone} onChange={(event) => onPhone(event.target.value)} />
    </div>
  )
}

export function TicketSheet({
  slug,
  eventId,
  eventName,
  hostedBy = null,
  metaBrand,
  tiers: publicTiers,
  groups,
  label,
  enabled,
  embeddedCheckout = false,
}: {
  slug: string
  eventId?: string
  eventName?: string
  /** "Hosted by …" for the event; shown on the checkout step so buyers know whose ticket it is. */
  hostedBy?: string | null
  /** Brand tags for Meta events (brand, event_city, …). */
  metaBrand?: MetaBrandParams
  tiers: PublicTier[]
  groups: { id: string; name: string; tiers: PublicTier[] }[]
  label: string
  enabled: boolean
  /** Public, purchasable events only. Draft previews leave this off. */
  embeddedCheckout?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<'tickets' | 'checkout'>('tickets')
  const [extra, setExtra] = useState<PublicTier[]>([])
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [signedIn, setSignedIn] = useState(false)
  const [hasSavedCustomer, setHasSavedCustomer] = useState(false)
  const [savePaymentMethod, setSavePaymentMethod] = useState(false)
  const [customerSessionClientSecret, setCustomerSessionClientSecret] = useState<string | null>(null)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState('')
  const [pending, setPending] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const idempotencyKey = useRef<string | null>(null)
  const [code, setCode] = useState('')
  const [unlockError, setUnlockError] = useState<string | null>(null)
  const [unlocking, setUnlocking] = useState(false)
  const [promoCode, setPromoCode] = useState('')
  const [promoApplied, setPromoApplied] = useState<{
    id: string
    code: string
    discountCents: number
    feeCents: number
    totalCents: number
    discountType: string
    discountValue: number
  } | null>(null)
  const [promoError, setPromoError] = useState<string | null>(null)
  const [promoChecking, setPromoChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({})
  const [continueHint, setContinueHint] = useState<string | null>(null)
  const [payDock, setPayDock] = useState<HTMLDivElement | null>(null)
  const onPayMode = useCallback(() => {}, [])
  const [quote, setQuote] = useState<FeeQuote | null>(null)
  const [quoting, setQuoting] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [moreBelow, setMoreBelow] = useState(false)
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? ''

  const tiers = useMemo(() => {
    const seen = new Set(publicTiers.map((tier) => tier.id))
    return [...publicTiers, ...extra.filter((tier) => !seen.has(tier.id))]
  }, [publicTiers, extra])

  const lines = useMemo(() => selectionLines(tiers, quantities), [tiers, quantities])
  const totals = useMemo(() => selectionTotals(lines), [lines])
  const apiItems = useMemo(() => lines.map((line) => ({
    ticketTypeId: line.ticketTypeId,
    quantity: line.bundleQuantity,
  })), [lines])
  const admissions = useMemo(() => purchaseAdmissions(apiItems.map((item) => {
    const tier = tiers.find((t) => t.id === item.ticketTypeId)
    return { quantity: item.quantity, bundleSize: tier?.bundleSize, admits: tier?.admits, isTable: tier?.isTable }
  })), [apiItems, tiers])
  const selectionKey = JSON.stringify(apiItems)
  const quoteReady = quoteMatchesIssuedTickets(quote, totals, quoting)
  const currency = quote?.currency ?? tiers.find((tier) => (quantities[tier.id] ?? 0) > 0)?.currency ?? 'usd'

  useEffect(() => {
    if (totals.issuedTickets === 0) {
      setQuote(null)
      setQuoting(false)
      return
    }
    const items = JSON.parse(selectionKey) as { ticketTypeId: string; quantity: number }[]
    const controller = new AbortController()
    setQuoting(true)
    fetch('/api/tickets/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items }),
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({})) as FeeQuote & { error?: string }
        if (!res.ok) throw new Error(data.error ?? 'Could not price that order.')
        setQuote(data)
        setError(null)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setQuote(null)
        setError(err instanceof Error ? err.message : 'Could not price that order.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setQuoting(false)
      })
    return () => controller.abort()
  }, [selectionKey, totals.issuedTickets])

  useEffect(() => {
    if (step === 'checkout') scrollerRef.current?.scrollTo({ top: 0 })
  }, [step])

  useEffect(() => {
    if (!open || !embeddedCheckout || !publishableKey.trim()) return
    void import('./EmbeddedCheckout')
      .then(({ preloadStripe }) => preloadStripe(publishableKey))
      .catch(() => {})
  }, [open, embeddedCheckout, publishableKey])

  useEffect(() => {
    if (!open) return
    fetch('/api/auth/customer/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((d: { customer: { name: string; email: string; phone?: string | null; gender?: string | null; hasSavedCustomer?: boolean } | null }) => {
        if (!d.customer) {
          setSignedIn(false)
          return
        }
        setSignedIn(true)
        setHasSavedCustomer(d.customer.hasSavedCustomer === true)
        const parts = d.customer.name.trim().split(' ')
        if (!firstName) setFirstName(parts[0] ?? '')
        if (!lastName) setLastName(parts.slice(1).join(' ') ?? '')
        if (!email) setEmail(d.customer.email)
        if (!phone && d.customer.phone) setPhone(d.customer.phone)
        if (!gender && d.customer.gender) setGender(d.customer.gender)
        if (d.customer.hasSavedCustomer) {
          fetch('/api/customer/payment-session', { credentials: 'include' })
            .then((r) => r.json())
            .then((session: { customerSessionClientSecret?: string | null }) => {
              setCustomerSessionClientSecret(session.customerSessionClientSecret ?? null)
            })
            .catch(() => setCustomerSessionClientSecret(null))
        }
      })
      .catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function setQty(id: string, qty: number) {
    const prev = quantities[id] ?? 0
    setQuantities((current) => ({ ...current, [id]: qty }))
    idempotencyKey.current = null
    setError(null)
    setContinueHint(null)
    setPromoApplied(null)
    setPromoError(null)
    if (qty > 0 && prev === 0 && eventId && eventName) {
      const tier = tiers.find((t) => t.id === id)
      const figures = tier ? addToCartFigures(tier, qty) : { valueCents: 0, admissions: qty }
      trackAddToCart({
        content_name: eventName,
        content_ids: [eventId],
        content_type: 'product',
        contents: [{ id: eventId, quantity: figures.admissions }],
        currency: 'USD',
        value: centsToDollars(figures.valueCents),
        num_items: figures.admissions,
        ...metaBrand,
        source_domain: browserSourceDomain(),
      }, `add_to_cart_${eventId}_${Date.now()}`)
    }
  }

  const localQuote = totals.issuedTickets > 0 && totals.feeUnits > 0
    ? buyerFeeQuote(totals.faceCents, totals.feeUnits)
    : null
  const baseQuote = quote ?? localQuote
  const due = promoApplied
    ? { feeCents: promoApplied.feeCents, totalCents: promoApplied.totalCents, discountCents: promoApplied.discountCents }
    : baseQuote
      ? { feeCents: baseQuote.feeCents, totalCents: baseQuote.totalCents, discountCents: 0 }
      : null
  const freeOrder = due?.totalCents === 0 && (promoApplied != null || selectionIsFree(totals))
  const localTotalLabel = promoApplied
    ? formatCents(promoApplied.totalCents, currency)
    : localQuote
      ? formatCents(localQuote.totalCents, currency)
      : null

  const canContinue = continueBlockReason({
    tickets: totals.issuedTickets,
    agreed,
  }) === null

  function tryContinue() {
    const reason = continueBlockReason({
      tickets: totals.issuedTickets,
      agreed,
    })
    if (reason) {
      setContinueHint(reason)
      return
    }
    setContinueHint(null)
    if (eventId && eventName) {
      const dueCents = due?.totalCents ?? totals.faceCents
      setAdvancedMatching(buyer)
      trackInitiateCheckout({
        content_name: eventName,
        content_ids: [eventId],
        content_type: 'product',
        contents: [{ id: eventId, quantity: admissions }],
        currency: 'USD',
        value: centsToDollars(dueCents),
        num_items: admissions,
        ...metaBrand,
        source_domain: browserSourceDomain(),
      })
    }
    setStep('checkout')
  }

  function onDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab') return
    const root = dialogRef.current
    if (!root) return
    const items = Array.from(root.querySelectorAll<HTMLElement>('button, [href], input, textarea, select'))
      .filter((el) => !el.hasAttribute('disabled'))
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  async function unlock() {
    const trimmed = code.trim()
    if (!trimmed) return
    setUnlocking(true)
    setUnlockError(null)
    try {
      const res = await fetch('/api/tickets/access-code', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ slug, code: trimmed }),
      })
      const data = await res.json().catch(() => ({})) as { tiers?: PublicTier[]; error?: string }
      if (!res.ok) {
        setUnlockError(data.error ?? 'Could not check that code.')
        return
      }
      const found = data.tiers ?? []
      if (found.length === 0) {
        setUnlockError('That code did not unlock a ticket.')
        return
      }
      setExtra((current) => {
        const seen = new Set(current.map((tier) => tier.id))
        return [...current, ...found.filter((tier) => !seen.has(tier.id))]
      })
      setCode('')
    } catch {
      setUnlockError('Could not check that code.')
    } finally {
      setUnlocking(false)
    }
  }

  async function applyPromo() {
    const trimmed = promoCode.trim().toUpperCase()
    if (!trimmed || !eventId) return
    setPromoChecking(true)
    setPromoError(null)
    try {
      const res = await fetch('/api/tickets/promo-code', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ eventId, code: trimmed, items: apiItems }),
      })
      const data = await res.json().catch(() => ({})) as {
        promoCodeId?: string
        code?: string
        discountCents?: number
        feeCents?: number
        totalCents?: number
        discountType?: string
        discountValue?: number
        error?: string
      }
      if (!res.ok || typeof data.discountCents !== 'number' || typeof data.feeCents !== 'number' || typeof data.totalCents !== 'number') {
        setPromoError(data.error ?? 'Invalid promo code.')
        return
      }
      setPromoApplied({
        id: data.promoCodeId!,
        code: data.code!,
        discountCents: data.discountCents,
        feeCents: data.feeCents,
        totalCents: data.totalCents,
        discountType: data.discountType!,
        discountValue: data.discountValue!,
      })
      setPromoCode('')
      idempotencyKey.current = null
    } catch {
      setPromoError('Could not check that code.')
    } finally {
      setPromoChecking(false)
    }
  }

  const surface = paymentSurface({
    allowEmbedded: embeddedCheckout,
    publishableKey,
    totalCents: localQuote?.totalCents ?? null,
    quoteReady: localQuote != null,
  })
  const buyer = {
    firstName,
    lastName,
    email,
    phone,
    gender: gender || null,
  }

  function clearField(field: CheckoutField) {
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function showFieldErrors(errors: CheckoutFieldErrors, field: CheckoutField) {
    setFieldErrors(errors)
    setError(null)
    requestAnimationFrame(() => {
      const scroller = scrollerRef.current
      const target = scroller?.querySelector<HTMLElement>(`[data-checkout-field="${field}"]`)
      if (!target || !scroller) return
      const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 12
      scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
      const focusable = target.matches('input, select, textarea')
        ? target
        : target.querySelector<HTMLElement>('input, select, textarea')
      focusable?.focus({ preventScroll: true })
    })
  }

  async function onCheckout(event: FormEvent) {
    event.preventDefault()
    if (!enabled || !agreed) return
    const gate = paymentContactGate(buyer, 'confirm')
    if (!gate.ok) {
      showFieldErrors(gate.errors, gate.field)
      return
    }
    if (!gate.buyer) return
    const parsed = { buyer: gate.buyer }
    if (apiItems.length === 0) return
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID()
    setPending(true)
    setError(null)
    try {
      const res = await fetch('/api/tickets/checkout-multi', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey.current,
        },
        body: JSON.stringify({
          items: apiItems,
          firstName: parsed.buyer.firstName,
          lastName: parsed.buyer.lastName,
          email: parsed.buyer.email,
          phone: parsed.buyer.phone,
          gender: parsed.buyer.gender,
          promoCodeId: promoApplied?.id ?? null,
        }),
      })
      const data = await res.json().catch(() => ({})) as { error?: string; url?: string }
      if (!res.ok || !data.url) {
        if (res.status !== 429) idempotencyKey.current = null
        setError(data.error ?? 'Checkout failed')
        setPending(false)
        return
      }
      window.location.assign(data.url)
    } catch {
      setError('Could not reach checkout. Try again.')
      setPending(false)
    }
  }

  async function claimFreeOrder() {
    if (!enabled || !agreed || !freeOrder) return
    const parsed = parsePublicCheckout(buyer)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    if (apiItems.length === 0) return
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID()
    setPending(true)
    setError(null)
    try {
      const res = await fetch('/api/tickets/free-order', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey.current,
        },
        body: JSON.stringify({
          items: apiItems,
          firstName: parsed.buyer.firstName,
          lastName: parsed.buyer.lastName,
          email: parsed.buyer.email,
          phone: parsed.buyer.phone,
          gender: parsed.buyer.gender,
          ...(promoApplied ? { promoCodeId: promoApplied.id } : {}),
          // Facebook click cookies, so Meta can match the free order to the ad click (server event).
          ...readBrowserMetaCookies(),
        }),
      })
      const data = await res.json().catch(() => ({})) as { error?: string; paymentIntentId?: string; clientSecret?: string; externalId?: string | null }
      if (!res.ok || !data.paymentIntentId || !data.clientSecret) {
        if (res.status === 400 || res.status === 409) idempotencyKey.current = null
        setError(data.error ?? 'Could not complete that order.')
        setPending(false)
        return
      }
      // Free orders are a Purchase worth $0. Same event id as the server event, so Meta counts it once.
      if (eventId && eventName) {
        try {
          if (takePurchaseSlot(data.paymentIntentId, window.sessionStorage)) {
            setExternalId(data.externalId, 'account')
            setAdvancedMatching(parsed.buyer)
            trackPurchase({
              content_name: eventName,
              content_ids: [eventId],
              content_type: 'product',
              contents: [{ id: eventId, quantity: admissions }],
              currency: 'USD',
              value: 0,
              ...metaBrand,
              source_domain: browserSourceDomain(),
              num_items: admissions,
            }, purchaseEventId(data.paymentIntentId))
          }
        } catch {
          // Tracking never blocks the tickets.
        }
      }
      window.location.assign(ticketReturnPath(data.paymentIntentId, data.clientSecret))
    } catch {
      setError('Could not reach checkout. Try again.')
      setPending(false)
    }
  }

  // Tickets or the access code can sit below the fold, behind the footer. Say so until they are in view.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!open || step !== 'tickets' || !scroller) { setMoreBelow(false); return }
    const check = () => setMoreBelow(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 48)
    check()
    scroller.addEventListener('scroll', check, { passive: true })
    const sizes = new ResizeObserver(check)
    sizes.observe(scroller)
    for (const child of scroller.children) sizes.observe(child)
    return () => { scroller.removeEventListener('scroll', check); sizes.disconnect() }
  }, [open, step])

  return (
    <>
      {!open ? (
      <div role="region" aria-label="Buy tickets" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pb-4 pt-8">
        <button
          type="button"
          data-testid="buy-tickets"
          disabled={!enabled}
          onClick={() => setOpen(true)}
          className="pointer-events-auto mx-auto flex h-14 w-full max-w-md items-center justify-center rounded-full bg-gold font-body text-base font-semibold text-white disabled:bg-white/10 disabled:text-white/40"
        >
          {label}
        </button>
      </div>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-[70]">
          <button
            type="button"
            aria-label="Close tickets"
            className="absolute inset-0 bg-black/70"
            onClick={() => setOpen(false)}
          />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ticket-sheet-title"
            data-testid="ticket-dialog"
            data-step={step}
            onKeyDown={onDialogKeyDown}
            className="absolute flex w-full flex-col overflow-hidden bg-black text-white max-md:inset-0 max-md:h-[100dvh] md:left-1/2 md:top-1/2 md:h-[min(844px,calc(100%-2rem))] md:w-[min(420px,calc(100%-2rem))] md:-translate-x-1/2 md:-translate-y-1/2 md:border md:border-white/15"
          >
            <div className="shrink-0 flex items-center gap-2 px-4 pb-2 pt-3">
              {step === 'checkout' ? (
                <button
                  type="button"
                  data-autofocus
                  onClick={() => setStep('tickets')}
                  className="flex h-9 w-9 items-center justify-center text-white"
                  aria-label="Back to tickets"
                >
                  <ArrowLeft size={20} aria-hidden />
                </button>
              ) : (
                <span className="w-9" />
              )}
              <h2 id="ticket-sheet-title" className="flex-1 text-center font-body text-base font-semibold">
                {step === 'checkout' ? 'Checkout' : 'Tickets'}
              </h2>
              <button
                type="button"
                data-autofocus={step === 'tickets' ? true : undefined}
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center text-white/70"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-8">
              {step === 'tickets' ? (
                <>
                  <TierGroups tiers={tiers} groups={groups} quantities={quantities} onChange={setQty} />
                  <div className="mt-3 rounded-2xl border border-white/10 p-3">
                    <p id="access-code-label" className="font-body text-xs uppercase tracking-[0.16em] text-white/50">Access code</p>
                    <div className="mt-2 flex gap-2">
                      <input
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            void unlock()
                          }
                        }}
                        autoComplete="off"
                        aria-labelledby="access-code-label"
                        placeholder="Code"
                        className="h-9 min-w-0 flex-1 border border-white/15 bg-black px-3 font-body text-sm text-white placeholder:text-white/30"
                      />
                      <button
                        type="button"
                        onClick={() => void unlock()}
                        disabled={unlocking || code.trim().length === 0}
                        className="h-9 border border-white/20 px-3 font-body text-xs uppercase tracking-[0.14em] text-white disabled:opacity-40"
                      >
                        {unlocking ? 'Checking' : 'Unlock'}
                      </button>
                    </div>
                    {unlockError ? <p className="mt-2 font-body text-xs text-gold">{unlockError}</p> : null}
                  </div>
                </>
              ) : (
                <div data-testid="checkout-step">
                  {eventName ? (
                    <div className="mb-3 border-b border-white/10 pb-3">
                      <p className="font-body text-sm font-semibold text-white">{eventName}</p>
                      <p className="mt-0.5 font-body text-xs text-white/55">
                        {hostedBy ? <>{hostedBy} · </> : null}Powered by LoveNRnB
                      </p>
                    </div>
                  ) : null}
                  <div data-testid="order-summary">
                    <ul className="space-y-2">
                      {lines.map((line) => {
                        const tier = tiers.find((item) => item.id === line.ticketTypeId)
                        return (
                          <li key={line.ticketTypeId} className="flex items-center justify-between gap-3 font-body text-sm text-white">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="truncate">{tier?.name}</span>
                              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/15 px-1.5 text-xs tabular-nums">{line.tickets}</span>
                            </span>
                            <span className="shrink-0 tabular-nums">{formatCents(line.faceCents, tier?.currency ?? currency)}</span>
                          </li>
                        )
                      })}
                    </ul>
                    {promoApplied ? (
                      <div className="mt-2 flex items-center justify-between gap-3 font-body text-sm">
                        <span className="flex items-center gap-1.5 text-green-400">
                          <span>Promo: {promoApplied.code}</span>
                          <button type="button" onClick={() => { setPromoApplied(null); idempotencyKey.current = null }} className="text-white/40 hover:text-white/70 text-xs">×</button>
                        </span>
                        <span className="shrink-0 tabular-nums text-green-400">-{formatCents(promoApplied.discountCents, currency)}</span>
                      </div>
                    ) : (
                      <div className="mt-2">
                        <div className="flex gap-2">
                          <input
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void applyPromo() } }}
                            placeholder="Promo code"
                            autoComplete="off"
                            className="h-8 min-w-0 flex-1 border border-white/10 bg-black px-2 font-body text-xs text-white placeholder:text-white/30"
                          />
                          <button
                            type="button"
                            onClick={() => void applyPromo()}
                            disabled={promoChecking || promoCode.trim().length === 0}
                            className="h-8 border border-white/15 px-2.5 font-body text-[11px] uppercase tracking-[0.12em] text-white/70 disabled:opacity-40"
                          >
                            {promoChecking ? '…' : 'Apply'}
                          </button>
                        </div>
                        {promoError ? <p className="mt-1 font-body text-xs text-gold">{promoError}</p> : null}
                      </div>
                    )}
                    <div className="mt-2 flex justify-between gap-3 font-body text-sm text-white/60">
                      <span>Service fee (incl. sales tax)</span>
                      <span className="tabular-nums">{due ? formatCents(due.feeCents, quote?.currency ?? currency) : '—'}</span>
                    </div>
                    {/* Entry windows for the tickets in this order (e.g. "Valid until 10:30 PM"). */}
                    {lines.map((line) => {
                      const tier = tiers.find((item) => item.id === line.ticketTypeId)
                      return tier?.entryNote ? (
                        <p key={`entry-${line.ticketTypeId}`} className="mt-2 font-body text-xs text-gold">
                          {tier.name}: {tier.entryNote}
                        </p>
                      ) : null
                    })}
                  </div>

                  <BuyerFields
                    firstName={firstName}
                    lastName={lastName}
                    email={email}
                    phone={phone}
                    errors={fieldErrors}
                    onFirstName={(value) => { setFirstName(value); clearField('firstName') }}
                    onLastName={(value) => { setLastName(value); clearField('lastName') }}
                    onEmail={(value) => { setEmail(value); clearField('email') }}
                    onPhone={(value) => { setPhone(value); clearField('phone') }}
                  />
                  <div className="mt-3" data-testid="attendee-questions">
                    <GenderField
                      value={gender}
                      error={fieldErrors.gender}
                      onChange={(value) => {
                        setGender(value)
                        clearField('gender')
                        setError(null)
                        void fetch('/api/auth/customer/me', {
                          method: 'PATCH',
                          credentials: 'include',
                          headers: { 'content-type': 'application/json' },
                          body: JSON.stringify({ gender: value }),
                        }).catch(() => {})
                      }}
                    />
                  </div>

                  {surface === 'embedded' && due && due.totalCents >= 50 && payDock ? (
                    <EmbeddedCheckout
                      publishableKey={publishableKey}
                      amountCents={due.totalCents}
                      currency={quote?.currency ?? currency}
                      items={apiItems}
                      buyer={buyer}
                      agreed={agreed}
                      payDock={payDock}
                      onNeedAgreement={() => setError('Agree to the terms to pay.')}
                      onContactInvalid={showFieldErrors}
                      onMode={onPayMode}
                      eventId={eventId}
                      eventName={eventName}
                      metaBrand={metaBrand}
                      promoCodeId={promoApplied?.id}
                      savePaymentMethod={savePaymentMethod}
                      customerSessionClientSecret={customerSessionClientSecret}
                      admissions={admissions}
                      onBuyer={(next) => {
                        setFirstName(next.firstName)
                        setLastName(next.lastName)
                        setEmail(next.email)
                        setPhone(next.phone)
                        setFieldErrors({})
                      }}
                    />
                  ) : null}
                  {surface === 'hosted' && !freeOrder ? (
                    <div className="mt-3" data-testid="payment-method">
                      <p className="font-body text-xs text-white/45">Payment method</p>
                      <p className="mt-1 flex h-11 items-center rounded-xl border border-white/15 px-3 font-body text-sm text-white">Pay with card</p>
                    </div>
                  ) : null}

                  {signedIn && !hasSavedCustomer ? (
                    <label className="mt-3 flex items-start gap-2 font-body text-sm text-white/80" htmlFor="save-payment-method">
                      <input
                        id="save-payment-method"
                        type="checkbox"
                        className="mt-1"
                        checked={savePaymentMethod}
                        onChange={(event) => setSavePaymentMethod(event.target.checked)}
                      />
                      <span>Save this card for next time. Stripe stores the card. We only do this if you check this box.</span>
                    </label>
                  ) : null}

                  {error ? <p className="mt-2 font-body text-sm text-gold" role="alert">{error}</p> : null}

                  <div className="mt-3 flex justify-between gap-3 font-body text-base font-semibold text-white">
                    <span>Total due</span>
                    <span className="tabular-nums" data-testid="total-due">
                      {due ? formatCents(due.totalCents, quote?.currency ?? currency) : '—'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {step === 'checkout' ? (
              <div className="shrink-0 border-t border-white/10 px-4 pb-3 pt-2">
                {freeOrder ? (
                  <div className="mt-2">
                    <button
                      type="button"
                      data-testid="get-tickets"
                      disabled={!enabled || pending || !agreed || !parsePublicCheckout(buyer).ok}
                      onClick={() => void claimFreeOrder()}
                      className="h-12 w-full rounded-full bg-[#CC0000] font-body text-base font-semibold text-white disabled:opacity-40"
                    >
                      {pending ? 'Sending tickets…' : 'Get tickets'}
                    </button>
                    <MarketingConsentNotice className="mt-2 text-center" />
                  </div>
                ) : surface === 'hosted' ? (
                  <form onSubmit={onCheckout} className="mt-2">
                    <button
                      type="submit"
                      data-testid="pay-total"
                      disabled={!enabled || pending || !agreed || !quoteReady || !requireCheckoutGender(gender).ok}
                      className="h-12 w-full rounded-full bg-[#CC0000] font-body text-base font-semibold text-white disabled:opacity-40"
                    >
                      {pending ? 'Paying…' : `Pay ${due ? formatCents(due.totalCents, currency) : ''}`}
                    </button>
                    <MarketingConsentNotice className="mt-2 text-center" />
                  </form>
                ) : (
                  <div ref={setPayDock} className="mt-2" />
                )}
              </div>
            ) : null}

            {step === 'tickets' ? (
              <div className="relative shrink-0 border-t border-white/10 px-4 pb-3 pt-2">
                {moreBelow ? (
                  <div className="pointer-events-none absolute inset-x-0 bottom-full flex justify-center bg-gradient-to-t from-black to-transparent pb-2 pt-8">
                    <button
                      type="button"
                      data-testid="more-tickets"
                      onClick={() => scrollerRef.current?.scrollBy({ top: scrollerRef.current.clientHeight * 0.7, behavior: 'smooth' })}
                      className="pointer-events-auto flex h-8 items-center gap-1 rounded-full border border-white/20 bg-black px-3 font-body text-xs text-white"
                    >
                      More options <ChevronDown size={14} aria-hidden />
                    </button>
                  </div>
                ) : null}
                <label className="mb-2 flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(event) => {
                      setAgreed(event.target.checked)
                      setContinueHint(null)
                    }}
                    className="mt-0.5 h-4 w-4 accent-gold"
                  />
                  <span className="font-body text-[11px] leading-snug text-white/60">
                    I agree to the{' '}
                    <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-white underline">Terms</a>
                    {' '}and{' '}
                    <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="text-white underline">Refund Policy</a>
                    . All sales are final unless we cancel or postpone.
                  </span>
                </label>
                {continueHint ? <p className="mb-2 font-body text-xs text-gold" role="status">{continueHint}</p> : null}
                {error ? <p className="mb-2 font-body text-sm text-gold" role="alert">{error}</p> : null}
                <button
                  type="button"
                  data-testid="continue-checkout"
                  disabled={!canContinue}
                  onClick={tryContinue}
                  className="h-12 w-full rounded-full bg-[#CC0000] font-body text-base font-semibold text-white disabled:opacity-40"
                >
                  {ticketButtonLabel(totals.issuedTickets, localTotalLabel)}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  )
}
