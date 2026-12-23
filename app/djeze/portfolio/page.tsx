import type { Metadata } from 'next'
import { ContentFeed } from '@/components/brands/ContentFeed'
import { DJEZE } from '@/lib/brands/djeze'
import { contentForSite } from '@/lib/content/store'

export const revalidate = 60

export const metadata: Metadata = { title: 'Portfolio' }

export default async function DjezePortfolio() {
  const work = await contentForSite('djeze', ['portfolio', 'recap', 'gallery'])
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-6xl">
        <h1 className="font-display text-6xl font-black uppercase">Portfolio</h1>
        <dl className="mt-8 grid max-w-xl grid-cols-2 gap-6">
          {DJEZE.stats.map((s) => (
            <div key={s.label}>
              <dt className="font-body text-[11px] uppercase tracking-[0.2em] text-white/50">{s.label}</dt>
              <dd className="mt-1 font-display text-5xl font-black">{s.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-12 grid gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {DJEZE.ventures.map((v) => (
            <div key={v.name} className="bg-black p-6">
              <p className="font-display text-2xl font-black uppercase">{v.name}</p>
              <p className="mt-2 font-body text-sm text-white/60">{v.blurb}</p>
              {v.href ? <a href={v.href} className="mt-4 inline-block font-body text-xs uppercase tracking-[0.2em] underline underline-offset-4">Visit</a> : null}
            </div>
          ))}
        </div>
        <ul className="mt-10 space-y-2">{DJEZE.accomplishments.map((a) => <li key={a} className="font-display text-2xl font-black uppercase">{a}</li>)}</ul>
        <div className="mt-14"><ContentFeed items={work} empty="" /></div>
      </div>
    </section>
  )
}
