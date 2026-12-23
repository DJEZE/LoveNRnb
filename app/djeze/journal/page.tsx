import type { Metadata } from 'next'
import { ContentFeed } from '@/components/brands/ContentFeed'
import { contentForSite } from '@/lib/content/store'

export const revalidate = 60
export const metadata: Metadata = { title: 'Journal' }

export default async function DjezeJournal() {
  const items = await contentForSite('djeze', ['article', 'announcement', 'video'])
  return (
    <section className="px-5 py-16">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-6xl font-black uppercase">Journal</h1>
        <p className="mt-3 max-w-xl font-body text-sm text-white/60">Notes on building brands, the business of nightlife, and what happens behind the scenes.</p>
        <div className="mt-12">
          <ContentFeed items={items} empty="First entries coming soon." />
        </div>
      </div>
    </section>
  )
}
