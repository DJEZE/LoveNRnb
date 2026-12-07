import type { Metadata } from 'next'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'
import { AcceptTransfer } from '@/components/tickets/AcceptTransfer'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Accept a ticket — LoveNRnB',
  robots: { index: false, follow: false },
}

export default async function AcceptTransferPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; check?: string }>
}) {
  const params = await searchParams
  const token = params.token?.trim() ?? ''
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-24 text-white">
        <div className="container mx-auto px-6 py-12 max-w-lg">
          <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">Tickets</p>
          <h1 className="font-display font-black uppercase text-4xl mb-3">Accept ticket</h1>
          <p className="font-body text-sm text-zinc-400 mb-8">
            Accepting issues a new QR code and the previous one stops working at the door. You can accept from the email link, with the code, or by signing in with the recipient email.
          </p>
          {params.check === '1' ? (
            <p className="font-body text-sm text-[#CC0000] mb-4" role="alert">This transfer can&apos;t be accepted.</p>
          ) : null}
          <AcceptTransfer token={token} />
        </div>
      </main>
      <Footer />
    </>
  )
}
