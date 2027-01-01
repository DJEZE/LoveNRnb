import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Privacy Policy',
}

const SECTIONS = [
  {
    title: 'Information We Collect',
    body: [
      'When you create an account, we collect your name, email address, and profile picture. If you sign in with Google, we receive your name, email address, and profile photo from Google solely to create and authenticate your account.',
      'When you purchase a ticket, we collect your name, email address, phone number, and payment information. Payment details are processed securely through Stripe — we do not store your full card number or CVV.',
      'We may also collect general usage data when you visit our website, including pages visited, time spent, and device type. This data is used solely to improve the site experience.',
    ],
  },
  {
    title: 'How We Use Your Information',
    body: [
      'We use your account information to authenticate you, deliver your tickets, and manage your order history.',
      'Your email address is used to send order confirmations, ticket delivery, event updates, and promotional communications from LoveNRnb. You can unsubscribe from marketing emails at any time.',
      'We do not sell, rent, or share your personal information with third parties for their marketing purposes.',
      'We share limited data with service providers (Clerk for authentication, Stripe for payments, Brevo for email) solely to operate our business. These providers are contractually bound to protect your data.',
    ],
  },
  {
    title: 'Google Sign-In',
    body: [
      'We offer Google Sign-In as a convenient way to create and access your account. When you use Google Sign-In, we receive your name, email address, and profile picture from Google.',
      'We use this information only to create or authenticate your LoveNRnb account. We do not access your Google contacts, Gmail, Google Drive, or any other Google services.',
      'You can revoke LoveNRnb\'s access to your Google account at any time by visiting your Google Account settings at myaccount.google.com/permissions.',
    ],
  },
  {
    title: 'Account Authentication',
    body: [
      'Account authentication is handled by Clerk (clerk.com), a trusted identity platform. Clerk stores your credentials securely and manages login sessions on our behalf.',
      'We do not store your password in plain text. If you sign in with email and password, your credentials are encrypted and stored securely by Clerk.',
    ],
  },
  {
    title: 'Email Communications',
    body: [
      'By creating an account or purchasing a ticket, you agree to receive transactional emails (order confirmations, ticket delivery). These cannot be opted out of as they are required to fulfill your purchase.',
      'You may also receive marketing emails about upcoming events and promotions. Every marketing email includes an unsubscribe link.',
      'We use Brevo to manage our email communications. Your data is stored securely and processed in accordance with their privacy policy.',
    ],
  },
  {
    title: 'Cookies & Tracking',
    body: [
      'Our website uses cookies and similar technologies to improve your browsing experience, maintain your login session, and analyze site usage.',
      'We use Meta Pixel and Google Analytics to measure the effectiveness of our advertising and understand how visitors use our site. These tools may set cookies on your device.',
      'We also share purchase details and hashed personal details (like your email, phone, name, ZIP code, city, state, gender, and date of birth, when you give them to us) with Meta to measure and improve our ads. To opt out, contact us at eze@lovenrnb.com.',
      'You can disable cookies in your browser settings at any time. Some site features, including staying logged in, may not function correctly without them.',
    ],
  },
  {
    title: 'Data Retention',
    body: [
      'We retain your account information for as long as your account is active or as needed to provide services. You may request deletion of your account at any time.',
      'Order and ticket records are retained for a minimum of 7 years for legal and financial compliance purposes.',
    ],
  },
  {
    title: 'Photography & Media Consent',
    body: [
      'By attending a LoveNRnb event, you acknowledge that photos and video may be taken and used for promotional purposes including social media, advertising, and press. If you have concerns, contact us before attending.',
    ],
  },
  {
    title: 'Data Security',
    body: [
      'We take reasonable precautions to protect your personal information, including encryption in transit (HTTPS) and at rest. Payment data is handled exclusively by PCI-compliant processors.',
      'No method of transmission over the internet is 100% secure. We cannot guarantee absolute security but will notify you promptly in the event of a data breach affecting your information.',
    ],
  },
  {
    title: 'Your Rights',
    body: [
      'You have the right to request access to, correction of, or deletion of any personal data we hold about you.',
      'To make a request, email us at eze@lovenrnb.com. We will respond within 30 days.',
      'If you signed in with Google and wish to disconnect your Google account from LoveNRnb, you may do so from your account settings or by emailing us.',
    ],
  },
  {
    title: 'Contact',
    body: [
      'LoveNRnb is operated by Fifty Hospitality LLC, Houston, TX.',
      'For privacy questions or data requests, contact us at eze@lovenrnb.com.',
    ],
  },
]

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <div className="container mx-auto px-6 pt-28 pb-20 max-w-3xl">

        {/* Back */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-body text-xs text-white/40 uppercase tracking-[0.2em] hover:text-white transition-colors mb-12"
        >
          ← Back
        </Link>

        {/* Header */}
        <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">Legal</p>
        <h1
          className="font-display font-black uppercase text-white leading-none mb-4"
          style={{ fontSize: 'clamp(3rem, 8vw, 7rem)', letterSpacing: '-0.03em' }}
        >
          Privacy Policy
        </h1>
        <p className="font-body text-sm text-white/30 mb-12">
          Last updated: December 2026 · Fifty Hospitality LLC, Houston, TX
        </p>

        <div className="w-full h-px bg-white/10 mb-12" />

        {/* Sections */}
        <div className="flex flex-col gap-10">
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <h2 className="font-display font-black uppercase text-white text-2xl lg:text-3xl mb-4 tracking-tight">
                {section.title}
              </h2>
              <div className="flex flex-col gap-3">
                {section.body.map((para, i) => (
                  <p key={i} className="font-body text-sm text-white/50 leading-relaxed">
                    {para}
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>

      </div>
    </main>
  )
}
