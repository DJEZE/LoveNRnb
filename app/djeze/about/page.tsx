import type { Metadata } from 'next'
import Image from 'next/image'
import { DJEZE } from '@/lib/brands/djeze'

export const metadata: Metadata = { title: 'About' }

export default function DjezeAbout() {
  return (
    <section className="px-5 py-16">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-2">
        <div className="relative aspect-[4/5] overflow-hidden bg-zinc-900">
          <Image src={DJEZE.photo} alt="DJEZE" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover object-top" />
        </div>
        <div>
          <p className="font-body text-xs uppercase tracking-[0.3em] text-white/50">{DJEZE.legalName}</p>
          <h1 className="mt-3 font-display text-6xl font-black uppercase leading-[0.9]">About DJEZE</h1>
          <p className="mt-6 font-body text-base leading-relaxed text-white/80">
            DJEZE is a founder, entertainment executive, DJ, curator and creative entrepreneur. He founded LoveNRnB and Fifty Hospitality, and creates experiences spanning nightlife, live music, festivals and cultural programming.
          </p>
          <dl className="mt-8 grid grid-cols-3 gap-6">
            {DJEZE.stats.map((s) => (
              <div key={s.label}>
                <dt className="font-body text-[11px] uppercase tracking-[0.1em] text-white/50 sm:tracking-[0.2em]">{s.label}</dt>
                <dd className="mt-1 font-display text-5xl font-black">{s.value}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-8 space-y-1 font-body text-xs uppercase tracking-[0.2em] text-white/70">{DJEZE.accomplishments.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      </div>
    </section>
  )
}
