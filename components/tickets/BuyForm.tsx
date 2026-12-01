'use client'

import { useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { formatCents } from '@/lib/tickets/money'
import type { PublicTier } from '@/lib/tickets/catalog'

export function BuyForm({ tiers }: { tiers: PublicTier[] }) {
  const onSale = tiers.filter((tier) => tier.onSale)
  const [tierId, setTierId] = useState(onSale[0]?.id ?? tiers[0]?.id ?? '')
  const tier = tiers.find((item) => item.id === tierId) ?? null
  const [quantity, setQuantity] = useState(tier?.minPerOrder ?? 1)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const idempotencyKey = useRef<string | null>(null)

  const choices = useMemo(() => {
    if (!tier || tier.selectable < 1) return []
    return Array.from({ length: tier.selectable - tier.minPerOrder + 1 }, (_, index) => tier.minPerOrder + index)
  }, [tier])

  const safeQuantity = choices.includes(quantity) ? quantity : choices[0] ?? 1
  const total = tier ? tier.priceCents * safeQuantity : 0

  function selectTier(nextId: string) {
    const next = tiers.find((item) => item.id === nextId)
    setTierId(nextId)
    setQuantity(next?.minPerOrder ?? 1)
    idempotencyKey.current = null
    setError(null)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!tier?.onSale) return
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID()
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/tickets/checkout', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey.current,
        },
        body: JSON.stringify({
          ticketTypeId: tier.id,
          quantity: safeQuantity,
          name,
          email,
          phone,
        }),
      })
      const body = await response.json().catch(() => ({})) as { error?: string; url?: string }
      if (!response.ok || !body.url) {
        if (response.status !== 429) idempotencyKey.current = null
        setError(body.error ?? 'Checkout failed')
        setPending(false)
        return
      }
      window.location.assign(body.url)
    } catch {
      setError('Could not reach checkout. You can try again.')
      setPending(false)
    }
  }

  if (tiers.length === 0) {
    return <p className="font-body text-white">No tickets are on sale.</p>
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-6">
      <fieldset className="space-y-3">
        <legend className="font-body text-sm text-white mb-3">Ticket</legend>
        {tiers.map((item) => (
          <label key={item.id} className="flex items-start gap-3 border border-white/20 p-4 cursor-pointer">
            <input
              type="radio"
              name="ticket"
              value={item.id}
              checked={item.id === tierId}
              disabled={!item.onSale}
              onChange={() => selectTier(item.id)}
              className="mt-1"
            />
            <span className="flex-1">
              <span className="block font-body text-white">{item.name}</span>
              <span className="block font-body text-sm text-white/80">
                {formatCents(item.priceCents, item.currency)} all-in
                {item.admits > 1 ? ` · admits ${item.admits}` : ''}
                {item.onSale ? ` · ${item.remaining} left` : item.reason ? ` · ${item.reason}` : ''}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {tier?.onSale && (
        <>
          <label className="block">
            <span className="block font-body text-sm text-white mb-2">Quantity</span>
            <select
              value={safeQuantity}
              onChange={(event) => {
                setQuantity(Number(event.target.value))
                idempotencyKey.current = null
              }}
              className="w-full border border-white/30 bg-black text-white px-3 py-3"
            >
              {choices.map((count) => (
                <option key={count} value={count}>{count}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block font-body text-sm text-white mb-2">Name</span>
            <input
              required
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full border border-white/30 bg-black text-white px-3 py-3"
            />
          </label>
          <label className="block">
            <span className="block font-body text-sm text-white mb-2">Email</span>
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full border border-white/30 bg-black text-white px-3 py-3"
            />
          </label>
          <label className="block">
            <span className="block font-body text-sm text-white mb-2">Phone (optional)</span>
            <input
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="w-full border border-white/30 bg-black text-white px-3 py-3"
            />
          </label>
          <p id="all-in-price" className="font-body text-sm text-white">
            All-in price. {formatCents(total, tier.currency)} is the amount charged to the card.
          </p>
          {error && <p role="alert" className="font-body text-sm text-white">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            aria-describedby="all-in-price"
            className="h-14 px-8 bg-[#CC0000] text-white font-body text-sm uppercase tracking-widest disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {pending ? 'Sending you to checkout…' : `Pay ${formatCents(total, tier.currency)}`}
          </button>
        </>
      )}
    </form>
  )
}
