import type { Metadata } from 'next'
import { DJEZE } from '@/lib/brands/djeze'

export const metadata: Metadata = { title: 'Music & Mixes' }

export default function DjezeMusic() {
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-6xl font-black uppercase">Music &amp; Mixes</h1>
        <p className="mt-4 font-body text-base text-white/70">Mixes and DJ sessions are posted on Instagram first.</p>
        <a href={DJEZE.instagram} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block bg-white px-6 py-3 font-body text-xs font-bold uppercase tracking-[0.2em] text-black">Watch on Instagram</a>
      </div>
    </section>
  )
}
