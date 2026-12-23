import type { Metadata } from 'next'
import { ContentFeed } from '@/components/brands/ContentFeed'
import { DJEZE } from '@/lib/brands/djeze'
import { contentForSite } from '@/lib/content/store'

export const revalidate = 60
export const metadata: Metadata = { title: 'Press & Accomplishments' }

export default async function DjezePress() {
  const [press, wins] = await Promise.all([contentForSite('djeze', ['press']), contentForSite('djeze', ['accomplishment'])])
  const accomplishments = [...DJEZE.accomplishments, ...wins.map((w) => w.title)]
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-5xl">
        <h1 className="font-display text-6xl font-black uppercase">Press</h1>
        <ul className="mt-8 grid gap-px bg-white/10 sm:grid-cols-2">
          {accomplishments.map((a) => <li key={a} className="bg-black p-5 font-display text-xl font-black uppercase">{a}</li>)}
          {DJEZE.stats.map((s) => <li key={s.label} className="bg-black p-5"><span className="font-display text-3xl font-black">{s.value}</span> <span className="font-body text-xs uppercase tracking-[0.2em] text-white/50">{s.label}</span></li>)}
        </ul>
        <div className="mt-14">
          <ContentFeed items={press} empty="Press coverage is added here as it runs. Media inquiries: use the contact page." />
        </div>
      </div>
    </section>
  )
}
