import { ClaimForm } from '@/components/account/ClaimForm'

export const dynamic = 'force-dynamic'

export default function ClaimPage() {
  return (
    <div className="px-5 pt-6 pb-10 max-w-2xl">
      <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
      <h1 className="font-display font-black uppercase text-3xl text-white leading-tight mb-3">Claim tickets</h1>
      <p className="font-body text-sm text-zinc-400 mb-6">
        Enter the order number from your ticket email. If that email is your verified Clerk email, we attach the order. Otherwise we email a one-time code to the address on the order.
      </p>
      <ClaimForm />
    </div>
  )
}
