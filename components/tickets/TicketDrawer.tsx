'use client'

import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { feeUnitsPerPurchase } from '@/lib/tickets/bundle'
import { formatCents } from '@/lib/tickets/money'
import { publicFromCents } from '@/lib/tickets/offer'
import type { PublicTier } from '@/lib/tickets/catalog'
import { GENDER_REQUIRED_ERROR, requireCheckoutGender } from '@/lib/tickets/buyer'
import { GenderField } from '@/components/tickets/GenderField'

type Selection = Record<string, number>

export function TicketDrawer({
  tiers,
  minPriceCents,
  eventName,
}: {
  tiers: PublicTier[]
  minPriceCents: number
  eventName: string
}) {
  const [open, setOpen] = useState(false)
  const [quantities, setQuantities] = useState<Selection>({})
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const idempotencyKey = useRef<string | null>(null)

  const onSaleTiers = tiers.filter((t) => t.onSale && t.visibility === 'public')
  const selected = tiers.filter((tier) => (quantities[tier.id] ?? 0) > 0)
  const faceCents = selected.reduce((sum, tier) => sum + tier.priceCents * (quantities[tier.id] ?? 0), 0)
  const feeUnits = selected.reduce((sum, tier) => sum + feeUnitsPerPurchase(tier) * (quantities[tier.id] ?? 0), 0)
  const totalCents = faceCents > 0 ? buyerFeeQuote(faceCents, feeUnits).totalCents : 0
  const fromCents = publicFromCents(tiers) ?? minPriceCents
  const totalItems = Object.values(quantities).reduce((s, v) => s + v, 0)

  function setQty(tierId: string, qty: number) {
    setQuantities((q) => ({ ...q, [tierId]: qty }))
    idempotencyKey.current = null
    setError(null)
  }

  function selectedItems() {
    return tiers
      .filter((t) => (quantities[t.id] ?? 0) > 0)
      .map((t) => ({ ticketTypeId: t.id, quantity: quantities[t.id] }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const items = selectedItems()
    if (items.length === 0) return
    if (!requireCheckoutGender(gender).ok) {
      setError(GENDER_REQUIRED_ERROR)
      return
    }
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID()
    setPending(true)
    setError(null)
    try {
      const isMulti = items.length > 1 || (items.length === 1 && onSaleTiers.length > 1)
      const url = isMulti ? '/api/tickets/checkout-multi' : '/api/tickets/checkout'
      const contact = { firstName, lastName, email, phone, gender }
      const body = isMulti
        ? JSON.stringify({ items, ...contact })
        : JSON.stringify({ ticketTypeId: items[0].ticketTypeId, quantity: items[0].quantity, ...contact })

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey.current },
        body,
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

  const anyAvailable = onSaleTiers.some((t) => t.selectable > 0)

  return (
    <>
      {/* Sticky bottom CTA */}
      <div className="fixed bottom-0 inset-x-0 z-40 pb-6 pt-3 px-5 bg-gradient-to-t from-black via-black/95 to-transparent">
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={!anyAvailable}
          className="w-full bg-red-500 hover:bg-red-400 disabled:bg-zinc-700 disabled:text-zinc-500 text-white font-semibold text-base py-4 rounded-full transition-colors disabled:cursor-not-allowed"
        >
          {anyAvailable
            ? `Buy tickets from ${formatCents(fromCents)}`
            : 'Sold out'}
        </button>
      </div>

      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/60"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Bottom drawer */}
      <div
        className={`fixed inset-x-0 bottom-0 z-50 bg-zinc-950 rounded-t-3xl transition-transform duration-300 ease-out ${
          open ? 'translate-y-0' : 'translate-y-full'
        }`}
        style={{ maxHeight: '90vh', overflowY: 'auto' }}
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-zinc-700 rounded-full" />
        </div>

        <div className="px-5 pt-2 pb-8">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-white font-bold text-lg">Select tickets</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-zinc-400 hover:text-white w-8 h-8 flex items-center justify-center rounded-full bg-zinc-800"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <form onSubmit={onSubmit} className="space-y-3">
            {/* Tier cards */}
            {tiers.filter((t) => t.visibility === 'public').map((tier) => {
              const qty = quantities[tier.id] ?? 0
              const max = tier.onSale ? Math.min(tier.selectable, tier.maxPerOrder) : 0
              const isSoldOut = !tier.onSale || tier.selectable === 0

              return (
                <div
                  key={tier.id}
                  className={`bg-zinc-900 rounded-2xl px-4 py-4 border transition-colors ${
                    qty > 0 ? 'border-red-500/60' : 'border-zinc-800'
                  } ${isSoldOut ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-semibold text-sm">{tier.name}</p>
                      {tier.description && (
                        <p className="text-zinc-500 text-xs mt-0.5">{tier.description}</p>
                      )}
                      <p className="text-zinc-400 text-sm mt-0.5">
                        {formatCents(buyerFeeQuote(tier.priceCents, feeUnitsPerPurchase(tier)).totalCents, tier.currency)}
                        {tier.admits > 1 ? ` · ${tier.admits} tickets` : ''}
                      </p>
                      {isSoldOut && tier.reason && (
                        <p className="text-zinc-600 text-xs mt-0.5">{tier.reason}</p>
                      )}
                    </div>
                    {!isSoldOut && max > 0 ? (
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => setQty(tier.id, Math.max(0, qty - 1))}
                          disabled={qty === 0}
                          className="w-9 h-9 rounded-full border border-zinc-700 text-white flex items-center justify-center hover:border-zinc-500 disabled:opacity-30 text-xl leading-none"
                          aria-label="Remove one"
                        >
                          −
                        </button>
                        <span className="w-5 text-center text-white font-semibold tabular-nums">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setQty(tier.id, Math.min(max, qty + 1))}
                          disabled={qty >= max}
                          className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center hover:bg-zinc-200 disabled:opacity-30 text-xl leading-none font-bold"
                          aria-label="Add one"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span className="text-zinc-600 text-xs shrink-0">Sold out</span>
                    )}
                  </div>
                </div>
              )
            })}

            {/* Contact fields — shown only when tickets selected */}
            {totalItems > 0 && (
              <div className="pt-2 space-y-3">
                <div className="border-t border-zinc-800 pt-4">
                  <p className="text-zinc-400 text-xs uppercase tracking-widest mb-3">Your info</p>
                  <div className="space-y-3">
                    <input
                      required
                      autoComplete="given-name"
                      placeholder="First name"
                      aria-label="First name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl text-white px-4 py-3 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                    />
                    <input
                      required
                      autoComplete="family-name"
                      placeholder="Last name"
                      aria-label="Last name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl text-white px-4 py-3 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                    />
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      placeholder="Email address"
                      aria-label="Email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl text-white px-4 py-3 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                    />
                    <input
                      required
                      type="tel"
                      autoComplete="tel"
                      placeholder="Phone"
                      aria-label="Phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl text-white px-4 py-3 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
                    />
                    <GenderField value={gender} onChange={setGender} />
                  </div>
                </div>

                {/* Total + checkout */}
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-zinc-500 text-xs uppercase tracking-widest">Total (all-in)</p>
                      <p className="text-white font-bold text-2xl">{formatCents(totalCents)}</p>
                    </div>
                    <span className="text-zinc-500 text-xs">{totalItems} ticket{totalItems > 1 ? 's' : ''}</span>
                  </div>
                  {/* T&C checkbox */}
                  <label className="flex items-start gap-3 cursor-pointer mb-4">
                    <input
                      type="checkbox"
                      checked={agreedToTerms}
                      onChange={(e) => setAgreedToTerms(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-red-500 shrink-0"
                    />
                    <span className="text-zinc-400 text-xs leading-relaxed">
                      I agree to the{' '}
                      <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-white underline">Terms &amp; Conditions</a>
                      {' '}and{' '}
                      <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="text-white underline">Refund Policy</a>.
                      All sales are final. No refunds except at organizer discretion.
                    </span>
                  </label>

                  {error && <p className="text-red-400 text-sm mb-3">{error}</p>}
                  <button
                    type="submit"
                    disabled={pending || !agreedToTerms || !requireCheckoutGender(gender).ok}
                    className="w-full bg-red-500 hover:bg-red-400 disabled:opacity-40 text-white font-semibold py-4 rounded-full text-base transition-colors"
                  >
                    {pending ? 'Opening checkout…' : `Checkout · ${formatCents(totalCents)}`}
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </>
  )
}
