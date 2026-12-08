import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Upcoming',
  description: 'Upcoming Close Quarterz recordings and live experiences.',
}

export default function UpcomingPage() {
  return (
    <main className="pt-16">
      <section className="max-w-7xl mx-auto px-4 pt-20 pb-8">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Close Quarterz</p>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-4">
          Upcoming
        </h1>
        <p className="font-body text-base text-white/40 max-w-lg">
          Next recordings and intimate live experiences.
        </p>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-16">
        <div className="border border-white/[0.06] p-20 text-center">
          <p className="font-body text-sm text-white/30 uppercase tracking-[0.2em] mb-6">
            Something&apos;s being recorded soon.
          </p>
          <p className="font-body text-xs text-white/20 mb-10">
            Follow us for announcements before they go public.
          </p>
          <Link
            href="/closequarterz/submit"
            className="inline-flex items-center justify-center h-11 px-8 font-body text-sm uppercase tracking-[0.15em] text-black bg-cq hover:bg-cq-light transition-colors"
          >
            Apply to Perform
          </Link>
        </div>
      </section>
    </main>
  )
}
