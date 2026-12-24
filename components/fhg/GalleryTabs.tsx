import { FLink } from './base'

export function GalleryTabs({ on }: { on: 'all' | 'albums' }) {
  const c = (x: boolean) => `fhg-d text-xl sm:text-2xl ${x ? 'text-white' : 'text-white/55 hover:text-white'}`
  return <nav aria-label="Gallery view" className="mt-10 flex flex-wrap gap-x-10 gap-y-3"><FLink href="/gallery" aria-current={on === 'all' ? 'page' : undefined} className={c(on === 'all')}>All Photography</FLink><FLink href="/gallery/albums" aria-current={on === 'albums' ? 'page' : undefined} className={c(on === 'albums')}>Event Albums</FLink></nav>
}
