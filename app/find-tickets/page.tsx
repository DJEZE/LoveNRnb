import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { TicketCard } from '@/components/account/TicketCard'
import { FindTicketsForm } from '@/components/tickets/FindTicketsForm'
import { IncomingTransfers } from '@/components/tickets/IncomingTransfers'
import { ShowTicketsButton } from '@/components/tickets/ShowTicketsButton'
import { readClerkProfile } from '@/lib/accounts/session'
import { linkVerifiedOrders, viewerForClerkUser } from '@/lib/accounts/sync'
import { INVALID_ACCESS_MESSAGE, TICKET_ACCESS_COOKIE } from '@/lib/tickets/access-code'
import { readAccessSession } from '@/lib/tickets/lookup'
import { listOwnedTickets, type OwnedTicket } from '@/lib/tickets/owned-tickets'
import { listIncomingTransfers } from '@/lib/tickets/transfer'
import { formatChicagoDate } from '@/lib/tickets/zoned-time'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Find tickets — LoveNRnB',
  robots: { index: false, follow: false },
}

export default async function FindTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; check?: string }>
}) {
  const params = await searchParams
  const token = params.token?.trim() ?? ''
  const failed = params.check === '1'
  const profile = await readClerkProfile()
  const verifiedEmail = profile?.primaryEmailVerified ? profile.primaryEmail : null
  if (verifiedEmail && profile) {
    const viewer = await viewerForClerkUser(profile.clerkUserId)
    if (!viewer.deleted && viewer.customerId) {
      await linkVerifiedOrders(viewer.customerId, profile.clerkUserId, verifiedEmail)
    }
  }
  const access = await readAccessSession((await cookies()).get(TICKET_ACCESS_COOKIE)?.value)
  const emails = [...new Set([verifiedEmail, access?.email].filter((email): email is string => Boolean(email)))]
  const lists = await Promise.all(emails.map((email) => listOwnedTickets(email)))
  const tickets = dedupe(lists.flat())
  const incomingLists = await Promise.all(emails.map((email) => listIncomingTransfers(email)))
  const incoming = incomingLists.flat()

  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-24 text-white">
        <div className="container mx-auto px-6 py-12 max-w-2xl">
          <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">Tickets</p>
          <h1 className="font-display font-black uppercase text-4xl text-white mb-3">Find tickets</h1>
          <p className="font-body text-sm text-zinc-400 mb-8">
            Enter the email you used at checkout. If we have tickets for it, we email a one-time link and code. An order number is optional and never shows a ticket by itself.
          </p>
          {token ? (
            <div className="mb-8 max-w-lg">
              <ShowTicketsButton token={token} />
            </div>
          ) : null}
          {failed ? <p className="font-body text-sm text-[#CC0000] mb-4" role="alert">{INVALID_ACCESS_MESSAGE}</p> : null}
          <FindTicketsForm />
          <div className="mt-8">
            <IncomingTransfers transfers={incoming} />
          </div>
          {tickets.length > 0 ? (
            <div className="mt-10 space-y-3">
              <h2 className="font-display font-black uppercase text-2xl">Your tickets</h2>
              {tickets.map((ticket) => (
                <div key={ticket.id}>
                  <p className="font-body text-xs text-zinc-500 mb-2">
                    {ticket.eventName}
                    {ticket.eventDate ? ` · ${formatChicagoDate(new Date(ticket.eventDate), { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                  </p>
                  <TicketCard ticket={ticket} />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </main>
      <Footer />
    </>
  )
}

function dedupe(tickets: OwnedTicket[]): OwnedTicket[] {
  const seen = new Set<string>()
  return tickets.filter((ticket) => {
    if (seen.has(ticket.id)) return false
    seen.add(ticket.id)
    return true
  })
}
