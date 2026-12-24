import { FLink } from '@/components/fhg/base'
import { PartnershipForm } from '@/components/fhg/Forms'
import { PhotoSet } from '@/components/fhg/Gallery'
import { BrandLogo } from '@/components/fhg/Pic'
import { FhgStats } from '@/components/fhg/Stats'
import { VideoFeature } from '@/components/fhg/Theater'
import { btnLine, btnRed, Head, PageHead, Section } from '@/components/fhg/ui'
import { homepagePhotos, leadVideo } from '@/lib/fhg/library'
import { loadSite, pageMeta } from '@/lib/fhg/page'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'Partnerships', description: 'Brand activations, sponsorships, venue partnerships, artist bookings and event production with Fifty Hospitality Group.', path: '/partnerships', image: '/images/elmusico-fest.jpg' })

const WAYS = [
  ['Brand partnerships', 'Put your brand inside the room: product placement, sampling, hosted bars and content made with the crowd.'],
  ['Brand activations', 'Built spaces and moments at festivals, concerts and weekly nights.'],
  ['Sponsorships', 'Title, stage and event sponsorship across one brand or the whole portfolio.'],
  ['Venue partnerships', 'Recurring nights and one time events programmed for your room.'],
  ['Artists and talent', 'Bookings, showcases, sessions and hosting for artists and DJs.'],
  ['Event production', 'Talent, staging, ticketing, door and promotion handled by one team.'],
  ['Corporate and private events', 'DJs, artists and full production for company events and private parties.'],
]

export default async function Partnerships() {
  const site = await loadSite()
  const { settings: s, brands, items } = site
  const photos = site.photos(homepagePhotos(items, ['/images/elmusico-fest.jpg', '/images/fest-sunnyside-carro.jpg', '/images/fest-kaash-crowd.jpg', '/images/fiftyhospitality/fridays-03.jpg', '/images/valentines-photo-booth-red-black.webp', '/images/offthewall/past-events/img-06.jpg'], 6))
  const lead = leadVideo(items)
  const lv = lead ? site.videos([lead]) : []
  return (
    <>
      <PageHead title={s.partnerships.heading} copy={s.partnerships.copy}>
        <div className="mt-10 flex flex-wrap gap-3"><a href="#inquire" className={btnRed}>Partner With Us</a>{s.partnerships.deckUrl ? <a href={s.partnerships.deckUrl} target="_blank" rel="noopener noreferrer" className={btnLine}>Download the company deck</a> : null}</div>
      </PageHead>
      <Section label="Company overview" className="!pt-10">
        <div className="grid gap-12 border-t border-white/20 pt-14 lg:grid-cols-2"><h2 className="fhg-d fhg-lg">Who we are</h2><div className="max-w-2xl font-body text-xl leading-relaxed text-white/85"><p>{s.about.p1}</p><p className="mt-6">{s.about.p2}</p></div></div>
      </Section>
      <Section label="Company numbers" className="bg-black !py-24"><FhgStats stats={s.stats} /></Section>
      <Section label="Ways to work together">
        <Head title="Ways to work together" />
        <dl>{WAYS.map(([t, d]) => <div key={t} className="grid gap-3 border-t border-white/20 py-7 lg:grid-cols-2 lg:gap-12"><dt className="fhg-d fhg-md">{t}</dt><dd className="max-w-2xl font-body text-lg leading-relaxed text-white/75">{d}</dd></div>)}</dl>
      </Section>
      {photos.length ? <div className="px-[clamp(0.5rem,1vw,1rem)]"><PhotoSet photos={photos} /></div> : null}
      <Section label="Our brands">
        <Head title="One team behind every brand" href="/brands" action="Our Brands" />
        <ul className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-5">{brands.map((b) => <li key={b.slug}><FLink href={`/brands/${b.slug}`} className="flex h-28 items-center opacity-90 transition-opacity hover:opacity-100"><BrandLogo logo={b.logo} name={b.name} className="w-full max-w-[9.5rem]" sizes="160px" /></FLink></li>)}</ul>
        {s.partnerships.audience || s.partnerships.reach ? (
          <div className="mt-24 grid gap-14 lg:grid-cols-2">
            {s.partnerships.audience ? <div><h2 className="fhg-d fhg-md">Audience</h2><p className="mt-5 max-w-xl whitespace-pre-line font-body text-lg text-white/80">{s.partnerships.audience}</p></div> : null}
            {s.partnerships.reach ? <div><h2 className="fhg-d fhg-md">Where we work</h2><p className="mt-5 max-w-xl whitespace-pre-line font-body text-lg text-white/80">{s.partnerships.reach}</p></div> : null}
          </div>
        ) : null}
      </Section>
      {lv.length ? <Section label="Recap" className="!pt-0"><VideoFeature v={lv[0]} list={lv} as="h2" /></Section> : null}
      <Section id="inquire" label="Partnership inquiry" className="bg-[#121214]">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.4fr]">
          <div><h2 className="fhg-d fhg-lg">Start the conversation</h2><p className="mt-6 max-w-sm font-body text-lg text-white/75">Tell us what you have in mind. Your details are used to answer you and are never added to a marketing list.</p></div>
          <PartnershipForm brands={site.names} />
        </div>
      </Section>
    </>
  )
}
