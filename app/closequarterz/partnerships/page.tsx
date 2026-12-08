import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Partnerships',
  description: 'Sponsor or partner with Close Quarterz. Brand integrations, session sponsorships, and creative partnerships.',
}

const OPPORTUNITIES = [
  {
    title: 'Sponsored Sessions',
    description: 'Your brand presented within a full artist or DJ session. Opening and closing cards, branded moments woven authentically into the content.',
  },
  {
    title: 'Season Sponsorship',
    description: 'Exclusive presenting partner across an entire season of sessions. Maximum visibility, integrated storytelling, audience alignment.',
  },
  {
    title: 'Branded DJ Sets',
    description: 'Commission a DJ set created in collaboration with your brand. Full editorial and social rights included.',
  },
  {
    title: 'Artist Showcases',
    description: 'Co-produce a live recording featuring artists in your target demographic. Great for brand launches and cultural credibility.',
  },
]

export default function PartnershipsPage() {
  return (
    <main className="pt-16">
      <section className="max-w-7xl mx-auto px-4 pt-20 pb-16">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Work With Us</p>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-6">
          Partnerships
        </h1>
        <p className="font-body text-base text-white/40 max-w-xl">
          Connect your brand to independent music, emerging talent and a highly engaged audience. Close Quarterz creates year-round brand moments without requiring a live event.
        </p>
      </section>

      {/* Opportunities */}
      <section className="max-w-7xl mx-auto px-4 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-px border border-white/[0.06] bg-white/[0.06]">
          {OPPORTUNITIES.map(({ title, description }) => (
            <div key={title} className="bg-[#070707] p-10">
              <h3 className="font-display text-xl font-black uppercase text-cq mb-4">{title}</h3>
              <p className="font-body text-sm text-white/50 leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Contact form */}
      <section className="max-w-2xl mx-auto px-4 py-16">
        <p className="font-body text-2xs uppercase tracking-[0.2em] text-white/30 mb-8">Get In Touch</p>
        <form
          action="/api/inquiry"
          method="POST"
          className="space-y-5"
        >
          <input type="hidden" name="type" value="cq-partnership" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Name</label>
              <input
                type="text"
                name="name"
                required
                className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors"
                placeholder="Your name"
              />
            </div>
            <div>
              <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Brand / Company</label>
              <input
                type="text"
                name="company"
                className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors"
                placeholder="Brand or company"
              />
            </div>
          </div>
          <div>
            <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Email</label>
            <input
              type="email"
              name="email"
              required
              className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors"
              placeholder="your@email.com"
            />
          </div>
          <div>
            <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Interest</label>
            <select
              name="interest"
              className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white transition-colors"
            >
              <option value="">Select an opportunity</option>
              {OPPORTUNITIES.map(o => (
                <option key={o.title} value={o.title}>{o.title}</option>
              ))}
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Message</label>
            <textarea
              name="message"
              rows={5}
              className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 py-3 font-body text-sm text-white placeholder:text-white/20 transition-colors resize-none"
              placeholder="Tell us about your brand and what you're looking for..."
            />
          </div>
          <button
            type="submit"
            className="w-full h-12 font-body text-sm uppercase tracking-[0.2em] text-black bg-cq hover:bg-cq-light transition-colors"
          >
            Send Inquiry
          </button>
        </form>
      </section>
    </main>
  )
}
