'use client'

import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { buyerFeeQuote } from '@/lib/tickets/buyer-fee'
import { feeUnitsPerPurchase } from '@/lib/tickets/bundle'
import { formatCents } from '@/lib/tickets/money'
import type { PublicTier } from '@/lib/tickets/catalog'
import { GENDER_REQUIRED_ERROR, requireCheckoutGender } from '@/lib/tickets/buyer'
import { GenderField } from '@/components/tickets/GenderField'

type Selection = Record<string, number>

export function BuyForm({ tiers }: { tiers: PublicTier[] }) {
  const [quantities, setQuantities] = useState<Selection>({})
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const idempotencyKey = useRef<string | null>(null)

  const onSaleTiers = tiers.filter((t) => t.onSale)
  const selected = tiers.filter((tier) => (quantities[tier.id] ?? 0) > 0)
  const faceCents = selected.reduce((sum, tier) => sum + tier.priceCents * (quantities[tier.id] ?? 0), 0)
  const feeUnits = selected.reduce((sum, tier) => sum + feeUnitsPerPurchase(tier) * (quantities[tier.id] ?? 0), 0)
  const totalCents = faceCents > 0 ? buyerFeeQuote(faceCents, feeUnits).totalCents : 0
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

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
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
      const isMulti = items.length > 1 || (items.length === 1 && items[0].quantity > 1 && onSaleTiers.length > 1)
      const url = isMulti ? '/api/tickets/checkout-multi' : '/api/tickets/checkout'
      const contact = { firstName, lastName, email, phone, gender }
      const body = isMulti
        ? JSON.stringify({ items, ...contact })
        : JSON.stringify({ ticketTypeId: items[0].ticketTypeId, quantity: items[0].quantity, ...contact })

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey.current },
        body,
      })
      const data = await response.json().catch(() => ({})) as { error?: string; url?: string }
      if (!response.ok || !data.url) {
        if (response.status !== 429) idempotencyKey.current = null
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

  if (tiers.length === 0) {
    return <p className="font-body text-white/70">No tickets available.</p>
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {tiers.map((tier) => {
        const qty = quantities[tier.id] ?? 0
        const max = tier.onSale ? Math.min(tier.selectable, tier.maxPerOrder) : 0
        return (
          <div
            key={tier.id}
            className={`border p-4 transition-colors ${
              qty > 0
                ? 'border-[#CC0000] bg-[#CC0000]/5'
                : tier.onSale
                  ? 'border-white/20 hover:border-white/40'
                  : 'border-white/10 opacity-60'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="font-body text-white font-medium">{tier.name}</p>
                {tier.description && (
                  <p className="font-body text-xs text-white/60 mt-0.5">{tier.description}</p>
                )}
                <p className="font-body text-sm text-white/70 mt-1">
                  {formatCents(buyerFeeQuote(tier.priceCents, feeUnitsPerPurchase(tier)).totalCents, tier.currency)} all-in
                  {tier.admits > 1 ? ` · ${tier.admits} tickets` : ''}
                </p>
                {!tier.onSale && tier.reason && (
                  <p className="font-body text-xs text-white/50 mt-1">{tier.reason}</p>
                )}
              </div>
              {tier.onSale && max > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQty(tier.id, Math.max(0, qty - 1))}
                    disabled={qty === 0}
                    className="w-8 h-8 border border-white/30 text-white flex items-center justify-center hover:border-white disabled:opacity-30 text-lg leading-none"
                    aria-label={`Remove one ${tier.name}`}
                  >
                    −
                  </button>
                  <span className="w-6 text-center font-body text-white tabular-nums">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty(tier.id, Math.min(max, qty + 1))}
                    disabled={qty >= max}
                    className="w-8 h-8 border border-white/30 text-white flex items-center justify-center hover:border-white disabled:opacity-30 text-lg leading-none"
                    aria-label={`Add one ${tier.name}`}
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          </div>
        )
      })}

      {totalItems > 0 && (
        <div className="pt-2 space-y-4">
          <div className="border-t border-white/10 pt-4">
            <p className="font-body text-sm text-white/70 mb-1">Order for</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                autoComplete="given-name"
                placeholder="First name"
                aria-label="First name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full border border-white/30 bg-transparent text-white px-3 py-3 text-sm placeholder:text-white/40 focus:outline-none focus:border-white"
              />
              <input
                required
                autoComplete="family-name"
                placeholder="Last name"
                aria-label="Last name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full border border-white/30 bg-transparent text-white px-3 py-3 text-sm placeholder:text-white/40 focus:outline-none focus:border-white"
              />
              <input
                required
                type="email"
                autoComplete="email"
                placeholder="Email address"
                aria-label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-white/30 bg-transparent text-white px-3 py-3 text-sm placeholder:text-white/40 focus:outline-none focus:border-white sm:col-span-2"
              />
            </div>
            <input
              required
              type="tel"
              autoComplete="tel"
              placeholder="Phone"
              aria-label="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full border border-white/30 bg-transparent text-white px-3 py-3 text-sm placeholder:text-white/40 focus:outline-none focus:border-white mt-3"
            />
            <div className="mt-3">
              <GenderField value={gender} onChange={setGender} />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="font-body text-xs text-white/50 uppercase tracking-widest">Total (all-in)</p>
              <p className="font-display font-black text-2xl text-white">{formatCents(totalCents)}</p>
            </div>
            <button
              type="submit"
              disabled={pending || !requireCheckoutGender(gender).ok}
              className="h-14 px-8 bg-[#CC0000] text-white font-body text-sm uppercase tracking-widest hover:bg-red-700 transition-colors disabled:opacity-40"
            >
              {pending ? 'Opening checkout…' : 'Get tickets'}
            </button>
          </div>

          {error && <p role="alert" className="font-body text-sm text-red-400">{error}</p>}
        </div>
      )}
    </form>
  )
}
