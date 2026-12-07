import { FindTicketsForm } from '@/components/tickets/FindTicketsForm'

export const dynamic = 'force-dynamic'

export default function ClaimPage() {
  return (
    <div className="px-5 pt-6 pb-10 max-w-2xl">
      <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
      <h1 className="font-display font-black uppercase text-3xl text-white leading-tight mb-3">Find tickets</h1>
      <p className="font-body text-sm text-zinc-400 mb-6">
        If the verified email on this account matches the purchase, those tickets are already here. Otherwise enter that email and we send a one-time link. An order number does not show tickets.
      </p>
      <FindTicketsForm />
    </div>
  )
}
