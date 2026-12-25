'use client'

import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FLink, track, TrackView, useLayer } from './base'

type NavBrand = { slug: string; name: string }
type Item = { href: string; label: string; under?: { href: string; label: string }[]; also?: string[] }

export function FhgNav({ brands }: { brands: NavBrand[] }) {
  const pathname = usePathname() ?? '/'
  const path = pathname.replace(/^\/fiftyhospitality/, '') || '/'
  const [solid, setSolid] = useState(false)
  const [menu, setMenu] = useState(false)
  const [drop, setDrop] = useState<string | null>(null)
  const navRef = useRef<HTMLElement>(null)
  const links: Item[] = [
    { href: '/', label: 'Home' },
    { href: '/about', label: 'About', under: [{ href: '/about', label: 'About us' }, { href: '/recaps', label: 'Recaps' }], also: ['/recaps', '/gallery', '/videos'] },
    { href: '/brands', label: 'Our Brands', under: [...brands.map((b) => ({ href: `/brands/${b.slug}`, label: b.name })), { href: '/brands', label: 'See all brands' }] },
    { href: '/calendar', label: 'Calendar' },
    { href: '/partnerships', label: 'Partnerships' },
  ]
  const closeRef = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setMenu(false), [])
  useLayer(menu, close)

  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => { setMenu(false); setDrop(null) }, [pathname])
  useEffect(() => { if (menu) closeRef.current?.focus() }, [menu])
  useEffect(() => {
    if (!drop) return
    const out = (e: Event) => { if (!navRef.current?.contains(e.target as Node)) setDrop(null) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrop(null) }
    document.addEventListener('pointerdown', out); document.addEventListener('focusin', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('focusin', out); document.removeEventListener('keydown', esc) }
  }, [drop])

  const on = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`))
  const active = (l: Item) => on(l.href) || !!l.also?.some(on)
  const item = (active: boolean) => `font-body text-[15px] transition-colors hover:text-white ${active ? 'text-white' : 'text-white/75'}`

  return (
    <>
      <TrackView metric="page_view" id={path} />
      <a href="#main" className="sr-only z-[70] bg-white px-4 py-3 font-body text-black focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-500 ${solid || drop ? 'bg-black' : 'bg-transparent'}`}>
        <div className="fhg-pad">
          <div className={`fhg-wrap flex items-center justify-between gap-8 transition-[height] duration-500 ${solid ? 'h-[72px]' : 'h-[84px]'}`}>
            <FLink href="/" aria-label="Fifty Hospitality Group home" className="shrink-0">
              <Image src="/images/brands/5ifty-logo.png" alt="5IFTY Hospitality Group" width={1400} height={770} priority sizes="120px" className="h-11 w-auto" />
            </FLink>
            <nav ref={navRef} aria-label="Main" className="hidden items-center gap-9 lg:flex">
              {links.map((l) => l.under ? (
                <div key={l.href} className="relative" onMouseEnter={() => setDrop(l.href)} onMouseLeave={() => setDrop(null)}>
                  <button type="button" aria-expanded={drop === l.href} aria-controls={`fhg-drop${l.href.replace('/', '-')}`} onClick={() => setDrop(l.href)} onFocus={() => setDrop((d) => (d && d !== l.href ? null : d))} className={item(active(l))}>{l.label}</button>
                  <div id={`fhg-drop${l.href.replace('/', '-')}`} hidden={drop !== l.href} className="absolute left-1/2 top-full w-56 -translate-x-1/2 pt-7">
                    <ul className="fhg-fade bg-black px-6 py-5">{l.under.map((u) => <li key={u.href}><FLink href={u.href} className="block py-2 font-body text-base text-white/75 hover:text-white">{u.label}</FLink></li>)}</ul>
                  </div>
                </div>
              ) : <FLink key={l.href} href={l.href} aria-current={on(l.href) ? 'page' : undefined} className={item(active(l))}>{l.label}</FLink>)}
            </nav>
            <div className="flex items-center gap-3">
              <FLink href="/calendar" onClick={() => track('ticket_click', 'nav')} className="hidden min-h-11 items-center bg-[#F3062D] px-6 font-body text-sm font-semibold text-white transition-colors hover:bg-white hover:text-black sm:inline-flex">Get Tickets</FLink>
              <button type="button" aria-expanded={menu} aria-controls="fhg-menu" onClick={() => setMenu(true)} className="flex min-h-11 items-center gap-3 font-body text-[15px] font-semibold lg:hidden">
                Menu
                <span aria-hidden className="grid gap-[6px]"><span className="block h-[2px] w-6 bg-white" /><span className="block h-[2px] w-6 bg-white" /></span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {menu ? (
        <div id="fhg-menu" data-fhg-layer role="dialog" aria-modal="true" aria-label="Menu" className="fhg-fade fixed inset-0 z-[60] overflow-y-auto bg-black lg:hidden">
          <div className="fhg-pad flex min-h-full flex-col">
            <div className="flex h-[84px] shrink-0 items-center justify-between">
              <Image src="/images/brands/5ifty-logo.png" alt="5IFTY Hospitality Group" width={1400} height={770} sizes="120px" className="h-11 w-auto" />
              <button ref={closeRef} type="button" onClick={close} className="min-h-11 font-body text-[15px] font-semibold">Close</button>
            </div>
            <nav aria-label="Main" className="flex-1 py-6">
              {links.map((l) => {
                const under = l.under?.filter((u) => u.href !== l.href)
                return (
                  <div key={l.href}>
                    <FLink href={l.href} onClick={close} aria-current={on(l.href) ? 'page' : undefined} className={`fhg-d block py-2 text-[clamp(1.9rem,9vw,3.25rem)] ${active(l) ? 'text-[#F3062D]' : ''}`}>{l.label}</FLink>
                    {under ? <ul className="mb-3 mt-1 grid gap-1 sm:grid-cols-2">{under.map((u) => <li key={u.href}><FLink href={u.href} onClick={close} className="block py-1.5 font-body text-lg text-white/75">{u.label}</FLink></li>)}</ul> : null}
                  </div>
                )
              })}
            </nav>
            <FLink href="/calendar" onClick={() => { track('ticket_click', 'menu'); close() }} className="mb-8 flex min-h-14 shrink-0 items-center justify-center bg-[#F3062D] font-body text-base font-semibold text-white">Get Tickets</FLink>
          </div>
        </div>
      ) : null}
    </>
  )
}
