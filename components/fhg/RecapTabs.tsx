import { FLink } from './base'

const TABS = [['videos', '/recaps', 'Videos'], ['photos', '/gallery', 'Gallery'], ['albums', '/gallery/albums', 'Event Albums']] as const

export function RecapTabs({ on }: { on: 'videos' | 'photos' | 'albums' }) {
  return <nav aria-label="Recaps" className="mt-10 flex flex-wrap gap-x-10 gap-y-3">{TABS.map(([k, href, t]) => <FLink key={k} href={href} aria-current={on === k ? 'page' : undefined} className={`fhg-d text-xl sm:text-2xl ${on === k ? 'text-white' : 'text-white/55 hover:text-white'}`}>{t}</FLink>)}</nav>
}
