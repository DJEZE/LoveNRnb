import { BrandTile } from '@/components/fhg/BrandTile'
import { FLink } from '@/components/fhg/base'
import { EventBrowser } from '@/components/fhg/Events'
import { NewsletterForm } from '@/components/fhg/Forms'
import { PhotoSet } from '@/components/fhg/Gallery'
import { FhgHero } from '@/components/fhg/Hero'
import { Cover } from '@/components/fhg/Pic'
import { FhgStats } from '@/components/fhg/Stats'
import { VideoFeature, VideoRail } from '@/components/fhg/Theater'
import { btnLine, btnRed, Head, Section } from '@/components/fhg/ui'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { loadFridays, loadSiteEvents } from '@/lib/fhg/events'
import { homepagePhotos, leadVideo } from '@/lib/fhg/library'
import { loadSite, pageMeta } from '@/lib/fhg/page'
import { loadSettings } from '@/lib/fhg/settings'
import { HOMEPAGE_PHOTOS } from '@/lib/fhg/static-media'

export const revalidate = 60
export async function generateMetadata() {
  const { seo } = await loadSettings()
  return pageMeta({ title: seo.title, absoluteTitle: true, description: seo.description, path: '/', image: seo.image })
}

const PARTNER = [
  ['Brand Partnerships', 'Brand Partnership'], ['Venue Partnerships', 'Venue Partnership'], ['Artist Bookings', 'Artist Booking'], ['Event Production', 'Event Production'], ['Corporate and Private Events', 'Corporate or Private Event'],
]

export default async function FhgHome() {
  const site = await loadSite()
  const { settings: s, brands, items } = site
  const [events, fridays] = await Promise.all([loadSiteEvents(s), loadFridays()])
  const fri = brands.find((b) => b.slug === 'fifty-fridays')
  const photos = site.photos(homepagePhotos(items, HOMEPAGE_PHOTOS, 14))
  const lead = leadVideo(items)
  const rest = items.filter((i) => i.kind === 'video' && i.key !== lead?.key)
  // One from each brand first, so the row is never all one brand.
  const mixed = [...new Set([...rest.filter((v) => v.featured), ...brands.flatMap((b) => rest.filter((v) => v.brands.includes(b.slug)).slice(0, 2)), ...rest])].slice(0, 10)
  const videos = site.videos(lead ? [lead, ...mixed] : mixed)
  const cqLead = leadVideo(items.filter((i) => i.brands.includes('closequarterz')))
  const cqStill = cqLead ? site.videos([cqLead])[0] : null
  const ordered = [...events.filter((e) => e.featured), ...events.filter((e) => !e.featured)]

  return (
    <>
      <FhgHero {...s.hero} />

      <Section id="impact" label="Company impact" className="!py-24 lg:!py-32"><FhgStats stats={s.stats} /></Section>

      <section aria-label="Our brands" className="pb-4">
        <div className="fhg-pad"><div className="fhg-wrap"><Head title="Our Brands" href="/brands" action="See all brands" /></div></div>
        <div className="grid gap-[clamp(0.5rem,1vw,1rem)] lg:grid-cols-2">
          {brands.map((b, i) => <AnimatedSection key={b.slug} direction="fade" className={i === 0 || (brands.length % 2 === 0 && i === brands.length - 1) ? 'lg:col-span-2' : ''}><BrandTile brand={b} still={b.slug === 'closequarterz' ? cqStill : null} feature={i === 0 || (brands.length % 2 === 0 && i === brands.length - 1)} /></AnimatedSection>)}
        </div>
      </section>

      <Section id="events" label="Upcoming experiences">
        <Head title="Upcoming Experiences" href="/calendar" action="Full calendar" />
        <EventBrowser events={ordered} fridays={fri && fridays.live ? fridays : null} fridaysImage={fri?.cover ?? '/images/fiftyhospitality/fridays-01.jpg'} brands={site.names} limit={6} />
      </Section>

      {photos.length ? (
        <section aria-label="Photography" className="bg-black py-20 sm:py-28">
          <div className="fhg-pad"><div className="fhg-wrap"><Head title="In The Moment." href="/gallery" action="View Full Gallery" /></div></div>
          <div className="px-[clamp(0.5rem,1vw,1rem)]"><PhotoSet photos={photos} /></div>
        </section>
      ) : null}

      {videos.length ? (
        <Section label="Videos">
          <Head title="Relive The Experience." href="/recaps" action="View All Recaps" />
          <VideoFeature v={videos[0]} list={videos} />
          {videos.length > 1 ? <div className="mt-14"><VideoRail videos={videos.slice(1)} /></div> : null}
        </Section>
      ) : null}

      <section aria-label="About" className="bg-[#121214]">
        <div className="grid lg:grid-cols-2">
          <div className="relative min-h-[26rem] lg:min-h-[48rem]"><Cover src={s.about.image} alt="Kaash Paige performing in the crowd at LoveNRnB Fest 2026" sizes="(min-width: 1024px) 50vw, 100vw" /></div>
          <AnimatedSection className="fhg-pad self-center py-20 lg:py-28">
            <h2 className="fhg-d fhg-lg">{s.about.heading}</h2>
            <p className="mt-8 max-w-xl font-body text-lg leading-relaxed text-white/80">{s.about.p1}</p>
            <p className="mt-5 max-w-xl font-body text-lg leading-relaxed text-white/80">{s.about.p2}</p>
            <FLink href="/about" className={`${btnLine} mt-10`}>Learn More</FLink>
          </AnimatedSection>
        </div>
      </section>

      <Section label="Partnerships">
        <div className="grid gap-14 lg:grid-cols-2">
          <AnimatedSection>
            <h2 className="fhg-d fhg-lg">{s.partnerships.heading}</h2>
            <p className="mt-7 max-w-lg font-body text-lg leading-relaxed text-white/75">{s.partnerships.copy}</p>
            <FLink href="/partnerships" className={`${btnRed} mt-10`}>Partner With Us</FLink>
          </AnimatedSection>
          <ul className="self-end border-t border-white/25">
            {PARTNER.map(([label, type]) => <li key={label} className="border-b border-white/25"><FLink href={`/partnerships?type=${encodeURIComponent(type)}#inquire`} className="fhg-d fhg-md block py-5 transition-colors hover:text-[#F3062D]">{label}</FLink></li>)}
          </ul>
        </div>
      </Section>

      <section aria-label="Newsletter" id="newsletter" className="fhg-pad bg-[#121214] py-20 sm:py-28">
        <div className="fhg-wrap grid gap-14 lg:grid-cols-[1fr_1.2fr]">
          <div><h2 className="fhg-d fhg-lg">{s.newsletter.heading}</h2><p className="mt-6 max-w-md font-body text-lg text-white/75">{s.newsletter.copy}</p></div>
          <NewsletterForm brands={site.names} />
        </div>
      </section>
    </>
  )
}
