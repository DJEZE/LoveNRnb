import type { Metadata } from 'next'
import { Navigation } from '@/components/Navigation'
import { Footer } from '@/components/Footer'

export const metadata: Metadata = {
  title: 'Terms & Conditions — LoveNRnB',
  robots: { index: false, follow: false },
}

const EFFECTIVE_DATE = 'December 4, 2026'

export default function TermsPage() {
  return (
    <>
      <Navigation />
      <main className="bg-black min-h-screen pt-24 pb-20">
        <div className="max-w-2xl mx-auto px-6">
          <p className="text-gold font-body text-2xs uppercase tracking-widest mb-3">LoveNRnB</p>
          <h1 className="font-display font-black text-white text-4xl uppercase mb-2">Terms &amp; Conditions</h1>
          <p className="text-zinc-500 text-sm mb-10">Effective {EFFECTIVE_DATE}</p>

          <div className="prose prose-invert prose-sm max-w-none space-y-8 text-zinc-300 leading-relaxed">

            <section>
              <h2 className="text-white font-semibold text-base mb-2">1. Agreement</h2>
              <p>By purchasing a ticket or attending any LoveNRnB event, you agree to these Terms &amp; Conditions. If you do not agree, do not purchase a ticket.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">2. Ticket Purchases</h2>
              <p>All ticket sales are processed securely through Stripe. By completing a purchase, you authorize the charge to your payment method. Tickets are non-transferable unless explicitly permitted by the organizer. Resale of tickets above face value is strictly prohibited.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">3. Event Entry</h2>
              <p>Valid photo ID matching the ticket holder name is required for entry. LoveNRnB reserves the right to refuse entry to any person for any reason, including but not limited to intoxication, disruptive behavior, or failure to comply with venue rules. No refunds will be issued for denied entry due to guest conduct.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">4. Age Policy</h2>
              <p>Age requirements vary by event and are listed on each event page. Guests who cannot provide valid government-issued ID proving the minimum age requirement will be denied entry without a refund.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">5. Event Changes &amp; Cancellations</h2>
              <p>LoveNRnB reserves the right to change event details including artists, venue, date, and time. If an event is cancelled by the organizer, ticket holders will be notified and refunds will be issued to the original payment method within 5–10 business days. LoveNRnB is not responsible for any travel, accommodation, or other expenses incurred.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">6. Conduct</h2>
              <p>Guests must comply with all venue rules and the instructions of event staff and security. Aggressive, violent, or disruptive behavior will result in immediate removal without refund. Recording or photographing performances may be restricted at certain events.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">7. Liability</h2>
              <p>Attendance at LoveNRnB events is at your own risk. LoveNRnB, its organizers, staff, and venue partners are not liable for any loss, injury, or damage sustained at any event. By attending, you release LoveNRnB from any such claims to the fullest extent permitted by law.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">8. Communications Opt-In</h2>
              <p>By purchasing a ticket, you agree to receive email and text (SMS) communications from LoveNRnB and Fifty Hospitality LLC regarding future events, updates, and promotions. Message and data rates may apply. You may opt out at any time by replying STOP to any text message or clicking unsubscribe in any email.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">9. Privacy</h2>
              <p>Your personal information (name, email, phone) is collected solely for the purpose of ticket fulfillment, event communications, and fan updates. We do not sell your information to third parties.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">9. Media Release</h2>
              <p>By attending any LoveNRnB event, you grant Fifty Hospitality LLC and its affiliates the right to capture and use your image, voice, and likeness in any media — especially for use on social media platforms — for promotional, commercial, or archival purposes. Your entry to the event confirms your consent to this media release without expectation of compensation or approval.</p>
            </section>

            <section>
              <h2 className="text-white font-semibold text-base mb-2">10. Contact</h2>
              <p>Questions? Email <a href="mailto:eze@lovenrnb.com" className="text-white underline">eze@lovenrnb.com</a>.</p>
            </section>

          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
