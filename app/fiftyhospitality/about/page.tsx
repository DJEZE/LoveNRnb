import { AlbumCard } from '@/components/fhg/AlbumCard'
import { FLink } from '@/components/fhg/base'
import { BrandLogo, Cover, Whole } from '@/components/fhg/Pic'
import { FhgStats } from '@/components/fhg/Stats'
import { btnLine, btnRed, Head, PageHead, Section } from '@/components/fhg/ui'
import { DJEZE_SITE } from '@/lib/fhg/brands'
import { loadSite, pageMeta } from '@/lib/fhg/page'

export const revalidate = 60
export const generateMetadata = () => pageMeta({ title: 'About', description: 'Fifty Hospitality Group is an independent Houston entertainment company producing festivals, concerts, nightlife and live experiences.', path: '/about', image: '/images/fest-kaash-crowd.jpg' })

export default async function About() {
  const { settings: s, brands, albums } = await loadSite()
  const featured = [...albums.filter((a) => a.featured), ...albums.filter((a) => !a.featured)].slice(0, 2)
  return (
    <>
      <PageHead title={s.about.heading} />
      <div className="relative aspect-[4/5] sm:aspect-[2/1]"><Cover src="/images/hero-concert.jpg" alt="Artist facing a crowd holding up phone lights at LoveNRnB Fest 2026" sizes="100vw" priority /></div>
      <Section label="Our story">
        <div className="grid gap-14 lg:grid-cols-2">
          <h2 className="fhg-d fhg-lg">Our story</h2>
          <div className="max-w-2xl font-body text-xl leading-relaxed text-white/85"><p>{s.about.p1}</p><p className="mt-6">{s.about.p2}</p></div>
          <h2 className="fhg-d fhg-lg">Our mission</h2>
          <p className="max-w-2xl font-body text-xl leading-relaxed text-white/85">{s.about.mission}</p>
        </div>
      </Section>
      <Section label="Company numbers" className="bg-black !py-24"><FhgStats stats={s.stats} /></Section>
      <Section label="Leadership">
        <div className="grid items-center gap-12 lg:grid-cols-[2fr_3fr] lg:gap-20">
          <div className="bg-[#121214]"><Whole src={s.about.founderPhoto} alt="Ugwueze Eze, Founder and CEO of Fifty Hospitality Group" sizes="(min-width: 1024px) 40vw, 100vw" className="block h-auto w-full" /></div>
          <div>
            <h2 className="fhg-d fhg-lg">Ugwueze Eze</h2>
            <p className="mt-3 font-body text-xl text-white/75">Founder &amp; CEO</p>
            <p className="mt-8 max-w-2xl font-body text-lg leading-relaxed text-white/85">{s.about.founderBio1}</p>
            <p className="mt-5 max-w-2xl font-body text-lg leading-relaxed text-white/85">{s.about.founderBio2}</p>
            <a href={DJEZE_SITE} className={`${btnLine} mt-10`}>Visit the DJEZE website</a>
          </div>
        </div>
      </Section>
      <Section label="Our brands" className="bg-[#121214]">
        <Head title="The portfolio" href="/brands" action="Our Brands" />
        <ul>
          {brands.map((b) => (
            <li key={b.slug} className="border-t border-white/20">
              <FLink href={`/brands/${b.slug}`} className="group grid items-center gap-6 py-8 sm:grid-cols-[13rem_1fr_auto] sm:gap-12">
                <BrandLogo logo={b.logo} name={b.name} className="max-h-24 w-36 sm:w-44" sizes="180px" />
                <span className="max-w-2xl font-body text-lg text-white/80">{b.description}</span>
                <span className="fhg-line justify-self-start font-body text-base font-semibold">Explore Brand</span>
              </FLink>
            </li>
          ))}
        </ul>
      </Section>
      {featured.length ? <Section label="Featured experiences"><Head title="Featured experiences" href="/gallery/albums" action="All albums" /><div className="grid gap-8 md:grid-cols-2">{featured.map((a) => <AlbumCard key={a.slug} a={a} />)}</div></Section> : null}
      <Section label="Partnerships" className="bg-black"><h2 className="fhg-d fhg-lg max-w-5xl">{s.partnerships.heading}</h2><p className="mt-7 max-w-xl font-body text-lg text-white/75">{s.partnerships.copy}</p><FLink href="/partnerships" className={`${btnRed} mt-10`}>Partner With Us</FLink></Section>
    </>
  )
}
