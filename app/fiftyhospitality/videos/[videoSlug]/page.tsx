import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FLink } from '@/components/fhg/base'
import { Player, VideoActions, VideoRail } from '@/components/fhg/Theater'
import { JsonLd } from '@/components/fhg/ui'
import { isBrand, ownerName } from '@/lib/fhg/brands'
import { findVideo, type MediaItem } from '@/lib/fhg/library'
import { absolute, fhgUrl, loadSite, pageMeta } from '@/lib/fhg/page'
import { toVideo } from '@/lib/fhg/view'

export const revalidate = 60
// Built on first visit, then cached.
export const generateStaticParams = () => []
type Props = { params: Promise<{ videoSlug: string }> }
const still = (v: MediaItem) => v.thumb ?? (v.youtubeId ? `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg` : null)
const about = (v: MediaItem) => v.description?.split('\n')[0].slice(0, 200) || `${v.title}, from ${v.brands.map(ownerName).join(' and ')}.`

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = findVideo((await loadSite()).items, decodeURIComponent((await params).videoSlug))
  if (!v) return { title: 'Video not found', robots: { index: false } }
  return pageMeta({ title: v.title, description: about(v), path: `/videos/${v.slug}`, image: still(v) })
}

export default async function VideoPage({ params }: Props) {
  const { videoSlug } = await params
  const site = await loadSite()
  const item = findVideo(site.items, decodeURIComponent(videoSlug))
  if (!item) notFound()
  const v = toVideo(item)
  const others = site.items.filter((i) => i.kind === 'video' && i.key !== item.key)
  const score = (i: MediaItem) => (i.brands.some((b) => item.brands.includes(b)) ? 2 : 0) + (i.category && i.category === item.category ? 1 : 0)
  const related = site.videos([...others].sort((a, b) => score(b) - score(a)).slice(0, 12))
  const thumb = still(item)
  return (
    <article className="fhg-pad pb-28 pt-28 sm:pt-32">
      <div className="mx-auto max-w-[1500px]">
        <div className={`relative mx-auto w-full bg-black ${v.isShort ? 'aspect-[9/16] max-h-[82svh] max-w-[calc(82svh*9/16)]' : 'aspect-video max-h-[82svh]'}`}><Player v={v} /></div>
        <div className="mt-8 flex flex-wrap items-start justify-between gap-8">
          <div className="max-w-4xl">
            <h1 className="fhg-d fhg-lg">{v.title}</h1>
            <p className="mt-5 font-body text-lg text-white/75">
              {item.brands.map((b, i) => <span key={b}>{i ? ', ' : ''}{isBrand(b) ? <FLink href={`/brands/${b}`} className="fhg-line">{ownerName(b)}</FLink> : ownerName(b)}</span>)}{[v.label, v.date].filter(Boolean).map((x) => ` · ${x}`)}
            </p>
            {v.description ? <p className="mt-6 max-w-2xl whitespace-pre-line font-body text-base leading-relaxed text-white/80 [overflow-wrap:anywhere]">{v.description}</p> : null}
          </div>
          <VideoActions v={v} />
        </div>
        {related.length ? <section aria-label="Related videos" className="mt-20"><h2 className="fhg-d fhg-md mb-6">More to watch</h2><VideoRail videos={related} /></section> : null}
      </div>
      {/* Search engines need a real upload date, so this is left out when we don't have one. */}
      {item.date && thumb ? <JsonLd data={{ '@context': 'https://schema.org', '@type': 'VideoObject', name: v.title, description: about(item), thumbnailUrl: [absolute(thumb)], uploadDate: item.date, url: fhgUrl(`/videos/${v.slug}`), ...(item.youtubeId ? { embedUrl: `https://www.youtube-nocookie.com/embed/${item.youtubeId}` } : { contentUrl: absolute(item.src!) }) }} /> : null}
    </article>
  )
}
