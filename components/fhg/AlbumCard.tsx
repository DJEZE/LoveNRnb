import { ownerName } from '@/lib/fhg/brands'
import type { Album } from '@/lib/fhg/library'
import { longDate } from '@/lib/fhg/view'
import { FLink } from './base'
import { Cover } from './Pic'

export function AlbumCard({ a }: { a: Album }) {
  return (
    <FLink href={`/gallery/${a.slug}`} className="group block">
      <span className="fhg-zoom relative block aspect-[3/2] overflow-hidden bg-[#121214]">{a.cover ? <Cover src={a.cover} alt="" sizes="(min-width: 768px) 50vw, 100vw" position="50% 30%" /> : null}</span>
      <span className="fhg-d fhg-md mt-5 block">{a.title}</span>
      <span className="mt-2 block font-body text-base text-white/70">{[longDate(a.date), a.venue, a.city, `${a.count} ${a.count === 1 ? 'photo' : 'photos'}`].filter(Boolean).join(' · ') || ownerName(a.brand)}</span>
    </FLink>
  )
}
