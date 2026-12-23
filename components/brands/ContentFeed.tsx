import { CONTENT_KIND_LABEL, embedUrl, type ContentItem } from '@/lib/content/store'

/** Recaps, galleries, videos, press and articles for a brand site. Styling follows the page (accent color). */
export function ContentFeed({ items, accent = '#FFFFFF', empty }: { items: ContentItem[]; accent?: string; empty: string }) {
  if (items.length === 0) return <p className="font-body text-sm text-white/50">{empty}</p>
  return (
    <div className="grid gap-10">
      {items.map((item) => {
        const embed = embedUrl(item.videoUrl)
        return (
          <article key={item.id} className="border-t border-white/10 pt-8">
            <p className="font-body text-[11px] uppercase tracking-[0.25em]" style={{ color: accent }}>{CONTENT_KIND_LABEL[item.kind]}</p>
            <h2 className="mt-2 font-display text-3xl font-black uppercase leading-none sm:text-4xl">{item.title}</h2>
            {item.summary ? <p className="mt-3 max-w-2xl font-body text-sm text-white/70">{item.summary}</p> : null}
            {embed ? (
              <div className="mt-5 aspect-video w-full overflow-hidden bg-zinc-900">
                <iframe src={embed} title={item.title} loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" className="h-full w-full" />
              </div>
            ) : item.videoUrl ? (
              <a href={item.videoUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block font-body text-xs uppercase tracking-[0.2em] underline underline-offset-4">Watch</a>
            ) : null}
            {item.imageUrls.length > 0 ? (
              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {item.imageUrls.slice(0, 12).map((src, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src} src={src} alt={`${item.title} photo ${i + 1}`} loading="lazy" className="aspect-square w-full object-cover" />
                ))}
              </div>
            ) : null}
            {item.body ? <div className="mt-5 max-w-2xl whitespace-pre-line font-body text-sm leading-relaxed text-white/80">{item.body}</div> : null}
            {item.linkUrl ? <a href={item.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block font-body text-xs uppercase tracking-[0.2em] underline underline-offset-4">Read more</a> : null}
          </article>
        )
      })}
    </div>
  )
}
