'use client'

import { useEffect, useState } from 'react'
import { formatCents } from '@/lib/tickets/money'

type Dispute = {
  id: string
  stripeDisputeId: string
  amountCents: number
  reason: string
  status: string
  outcome: string | null
  evidenceDueAt: string | null
  createdAt: string
  order: {
    publicNumber: string
    email: string
    name: string
    totalCents: number
    stripePaymentIntentId: string | null
    event: { name: string }
  }
}

const STATUS_COLORS: Record<string, string> = {
  needs_response: 'bg-red-950 text-red-400 border-red-800',
  under_review: 'bg-yellow-950 text-yellow-400 border-yellow-800',
  won: 'bg-green-950 text-green-400 border-green-800',
  lost: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  charge_refunded: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  warning_needs_response: 'bg-orange-950 text-orange-400 border-orange-800',
  warning_under_review: 'bg-yellow-950 text-yellow-400 border-yellow-800',
  warning_closed: 'bg-zinc-800 text-zinc-400 border-zinc-700',
}

const REASON_LABELS: Record<string, string> = {
  fraudulent: 'Fraudulent',
  duplicate: 'Duplicate charge',
  product_not_received: 'Product not received',
  product_unacceptable: 'Product unacceptable',
  credit_not_processed: 'Credit not processed',
  subscription_canceled: 'Subscription canceled',
  unrecognized: 'Unrecognized charge',
  general: 'General',
}

export default function DisputesPage() {
  const [disputes, setDisputes] = useState<Dispute[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/admin/disputes')
      .then((r) => r.json())
      .then((d: { disputes: Dispute[] }) => { setDisputes(d.disputes); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const open = disputes.filter((d) => !['won', 'lost', 'charge_refunded', 'warning_closed'].includes(d.status))
  const closed = disputes.filter((d) => ['won', 'lost', 'charge_refunded', 'warning_closed'].includes(d.status))

  return (
    <div className="p-6 max-w-3xl">
      <h1 className="text-xl font-bold text-white mb-1">Disputes</h1>
      <p className="text-zinc-400 text-sm mb-6">
        Chargebacks from your payment processor. Fight disputes in{' '}
        <a href="https://dashboard.stripe.com/disputes" target="_blank" rel="noopener noreferrer" className="text-white underline">
          Stripe Dashboard
        </a>{' '}
        — submit evidence before the deadline.
      </p>

      {loading ? (
        <p className="text-zinc-500 text-sm">Loading…</p>
      ) : disputes.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-8 text-center">
          <p className="text-zinc-400 text-sm">No disputes on record.</p>
        </div>
      ) : (
        <>
          {open.length > 0 && (
            <div className="mb-6">
              <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3">Needs attention ({open.length})</p>
              <div className="flex flex-col gap-3">
                {open.map((d) => <DisputeCard key={d.id} dispute={d} />)}
              </div>
            </div>
          )}
          {closed.length > 0 && (
            <div>
              <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3">Closed ({closed.length})</p>
              <div className="flex flex-col gap-3">
                {closed.map((d) => <DisputeCard key={d.id} dispute={d} />)}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function DisputeCard({ dispute: d }: { dispute: Dispute }) {
  const colorClass = STATUS_COLORS[d.status] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'
  const dueDate = d.evidenceDueAt ? new Date(d.evidenceDueAt) : null
  const daysLeft = dueDate ? Math.ceil((dueDate.getTime() - Date.now()) / 86400000) : null
  const urgent = daysLeft !== null && daysLeft <= 3 && daysLeft > 0

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-white font-semibold text-sm">{d.order.name}</p>
          <p className="text-zinc-500 text-xs mt-0.5">{d.order.email} · {d.order.event.name}</p>
          <p className="text-zinc-600 text-xs mt-0.5">Order {d.order.publicNumber}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-white font-semibold">{formatCents(d.amountCents)}</p>
          <span className={`inline-block mt-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${colorClass}`}>
            {d.status.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500 mb-3">
        <span>Reason: <span className="text-zinc-300">{REASON_LABELS[d.reason] ?? d.reason}</span></span>
        {dueDate && (
          <span className={urgent ? 'text-red-400 font-semibold' : ''}>
            Evidence due: {dueDate.toLocaleDateString()}{daysLeft !== null && daysLeft > 0 ? ` (${daysLeft}d left)` : daysLeft === 0 ? ' (today!)' : ''}
          </span>
        )}
        {d.outcome && <span>Outcome: <span className="text-zinc-300">{d.outcome}</span></span>}
      </div>

      <a
        href={`https://dashboard.stripe.com/disputes/${d.stripeDisputeId}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
      >
        Fight in Stripe
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
        </svg>
      </a>
    </div>
  )
}
