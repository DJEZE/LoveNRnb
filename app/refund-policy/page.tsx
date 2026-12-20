import type { Metadata } from 'next'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'

export const metadata: Metadata = {
  title: 'Refund Policy — LoveNRnB',
  robots: { index: false, follow: false },
}

const EFFECTIVE_DATE = 'December 4, 2026'

export default function RefundPolicyPage() {
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-24 pb-20">
        <div className="max-w-2xl mx-auto px-6">
          <p className="text-gold font-body text-2xs uppercase tracking-widest mb-3">LoveNRnB</p>
          <h1 className="font-display font-black text-white text-4xl uppercase mb-2">Refund Policy</h1>
          <p className="text-zinc-500 text-sm mb-10">Effective {EFFECTIVE_DATE}</p>

          <div className="space-y-8 text-zinc-300 text-sm leading-relaxed">

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-5 py-5">
              <p className="text-white font-semibold mb-1">All sales are final.</p>
              <p>Tickets purchased for LoveNRnB events are non-refundable and non-exchangeable unless the event is cancelled or postponed by the organizer.</p>
            </div>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">Event Cancellation</h2>
              <p>If LoveNRnB cancels an event, all ticket holders will receive a full refund to their original payment method within 5–10 business days. You will be notified via the email address used at checkout.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">Event Postponement</h2>
              <p>If an event is postponed, your ticket will remain valid for the rescheduled date. If you are unable to attend the new date, contact us at <a href="mailto:tickets@lovenrnb.com" className="text-white underline">tickets@lovenrnb.com</a> within 7 days of the postponement announcement to request a refund.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">No-Shows &amp; Denied Entry</h2>
              <p>No refunds are issued for failure to attend, late arrival, or denial of entry due to guest conduct, failure to meet age requirements, or failure to present valid ID.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">Duplicate Purchases</h2>
              <p>If you accidentally purchased duplicate tickets, contact us at <a href="mailto:tickets@lovenrnb.com" className="text-white underline">tickets@lovenrnb.com</a> within 24 hours of purchase. Refunds for duplicate purchases are at the discretion of LoveNRnB.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">Chargebacks</h2>
              <p>Initiating a chargeback for a valid ticket purchase is considered fraudulent and will result in permanent denial of entry to all future LoveNRnB events. We retain records of all ticket purchases and will contest any fraudulent chargebacks.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">Contact Us</h2>
              <p>For any questions about your order or this policy, email <a href="mailto:tickets@lovenrnb.com" className="text-white underline">tickets@lovenrnb.com</a>. Please include your order number in your message.</p>
            </section>

          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
