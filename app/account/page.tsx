import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ProfileForm } from '@/components/account/ProfileForm'
import { currentPartner } from '@/lib/partners/access'

export const dynamic = 'force-dynamic'

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tickets?: string }> }) {
  let user = null
  try {
    user = await currentUser()
  } catch { /* currentUser() failed — treat as not signed in */ }
  if (!user) redirect('/sign-in')

  // Venue partners land on their dashboard. /account?tickets=1 still opens their own tickets.
  const partner = await currentPartner()
  if (partner && !(await searchParams).tickets) redirect('/partner')

  const firstName = user.firstName ?? 'there'

  return (
    <div className="px-5 pt-6 pb-10 max-w-2xl">
      <div className="mb-8">
        <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
        <h1 className="font-display font-black uppercase text-3xl text-white leading-tight">
          Hey, {firstName}
        </h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 mb-10">
        <Link
          href="/account/tickets"
          className="group bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-5 flex items-center justify-between hover:border-zinc-600 transition-colors"
        >
          <div>
            <p className="font-body text-xs uppercase tracking-[0.15em] text-zinc-500 mb-1">My Tickets</p>
            <p className="font-display font-black uppercase text-white text-xl leading-tight">View Passes</p>
            <p className="font-body text-xs text-zinc-500 mt-1">Your digital tickets &amp; QR codes</p>
          </div>
          <div className="shrink-0 ml-4">
            <div className="h-12 w-12 rounded-xl bg-zinc-800 group-hover:bg-[#CC0000] transition-colors flex items-center justify-center">
              <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
              </svg>
            </div>
          </div>
        </Link>

        <Link
          href="/account/orders"
          className="group bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-5 flex items-center justify-between hover:border-zinc-600 transition-colors"
        >
          <div>
            <p className="font-body text-xs uppercase tracking-[0.15em] text-zinc-500 mb-1">Orders</p>
            <p className="font-display font-black uppercase text-white text-xl leading-tight">Past orders</p>
            <p className="font-body text-xs text-zinc-500 mt-1">Receipts linked to this account</p>
          </div>
        </Link>
        <Link
          href="/account/saved"
          className="group bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-5 flex items-center justify-between hover:border-zinc-600 transition-colors"
        >
          <div>
            <p className="font-body text-xs uppercase tracking-[0.15em] text-zinc-500 mb-1">Saved</p>
            <p className="font-display font-black uppercase text-white text-xl leading-tight">Saved events</p>
            <p className="font-body text-xs text-zinc-500 mt-1">Events you bookmarked while signed in</p>
          </div>
        </Link>
        <Link
          href="/account/claim"
          className="group bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-5 flex items-center justify-between hover:border-zinc-600 transition-colors"
        >
          <div>
            <p className="font-body text-xs uppercase tracking-[0.15em] text-zinc-500 mb-1">Guest orders</p>
            <p className="font-display font-black uppercase text-white text-xl leading-tight">Find tickets</p>
            <p className="font-body text-xs text-zinc-500 mt-1">Purchase email and a one-time code</p>
          </div>
        </Link>
        <Link
          href="/events"
          className="group bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-5 flex items-center justify-between hover:border-zinc-600 transition-colors"
        >
          <div>
            <p className="font-body text-xs uppercase tracking-[0.15em] text-zinc-500 mb-1">Events</p>
            <p className="font-display font-black uppercase text-white text-xl leading-tight">Get Tickets</p>
            <p className="font-body text-xs text-zinc-500 mt-1">Browse upcoming events</p>
          </div>
          <div className="shrink-0 ml-4">
            <div className="h-12 w-12 rounded-xl bg-zinc-800 group-hover:bg-[#CC0000] transition-colors flex items-center justify-center">
              <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
          </div>
        </Link>
      </div>

      <div>
        <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-4">My Profile</p>
        <ProfileForm />
      </div>
    </div>
  )
}
