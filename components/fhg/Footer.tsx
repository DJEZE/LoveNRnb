import Image from 'next/image'
import type { SiteBrand, FhgSettings } from '@/lib/fhg/settings'
import { TICKETS } from '@/lib/fhg/brands'
import { FLink } from './base'

const a = 'block py-1.5 font-body text-[15px] text-white/70 transition-colors hover:text-white'
const Col = ({ title, children }: { title: string; children: React.ReactNode }) => <div><h2 className="mb-3 font-body text-[15px] font-semibold text-white">{title}</h2>{children}</div>

export function FhgFooter({ brands, settings }: { brands: SiteBrand[]; settings: FhgSettings }) {
  const youtube = brands.flatMap((b) => b.socials.filter((s) => /youtube/i.test(s.label)).map((s) => ({ name: b.name, href: s.href })))
  return (
    <footer className="fhg-pad border-t border-white/15 bg-black pb-10 pt-20">
      <div className="fhg-wrap">
        <div className="grid gap-14 lg:grid-cols-[1.3fr_3fr]">
          <div>
            <Image src="/images/brands/5ifty-logo.png" alt="5IFTY Hospitality Group" width={1400} height={770} sizes="260px" className="h-auto w-56" />
            <p className="mt-6 font-body text-[15px] text-white/70">{settings.contact.city}</p>
            {settings.socials.length ? <ul className="mt-4 flex flex-wrap gap-5">{settings.socials.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer" className="fhg-line font-body text-[15px]">{s.label}</a></li>)}</ul> : null}
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
            <Col title="Company">
              <FLink href="/about" className={a}>About</FLink><FLink href="/brands" className={a}>Our Brands</FLink><FLink href="/events" className={a}>Events</FLink>
              <FLink href="/partnerships" className={a}>Partnerships</FLink><FLink href="/contact" className={a}>Contact</FLink><FLink href="/join" className={a}>Join Our Team</FLink>
            </Col>
            <Col title="Brands">{brands.map((b) => <FLink key={b.slug} href={`/brands/${b.slug}`} className={a}>{b.name}</FLink>)}</Col>
            <Col title="Media">
              <FLink href="/gallery" className={a}>Photography</FLink><FLink href="/videos" className={a}>Videos</FLink>
              {youtube.map((y) => <a key={y.href} href={y.href} target="_blank" rel="noopener noreferrer" className={a}>YouTube: {y.name}</a>)}
            </Col>
            <Col title="Support">
              <a href={`${TICKETS}/events`} className={a}>Get Tickets</a><a href={`${TICKETS}/find-tickets`} className={a}>My Tickets</a><a href={`mailto:tickets@lovenrnb.com`} className={a}>Ticket Support</a>
              <a href={`${TICKETS}/privacy`} className={a}>Privacy Policy</a><a href={`${TICKETS}/terms`} className={a}>Terms and Conditions</a>
            </Col>
          </div>
        </div>
        <div className="mt-20 flex flex-wrap justify-between gap-4 border-t border-white/15 pt-6 font-body text-sm text-white/60">
          <p>© {new Date().getFullYear()} Fifty Hospitality Group</p>
          <p>Tickets powered by LoveNRnB</p>
        </div>
      </div>
    </footer>
  )
}
