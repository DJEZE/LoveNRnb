import type { BrandKey } from '@/lib/mobile-events'

/**
 * Brand page content for the iOS app, mirroring the public pages (/live, /fest, /offthewall, /closequarterz).
 * Those pages are hand-written, so this is the one place the app's copy lives. Served by
 * GET /api/mobile/brands/[key]; the app never carries its own text. Live markets, upcoming events and
 * Close Quarterz videos are read from the same database queries the website uses.
 */
export type BrandItem = { label: string; value?: string; sub?: string; badge?: string }
export type BrandBlock = {
  id: string
  kicker?: string
  title?: string
  paragraphs?: string[]
  items?: BrandItem[]
  chips?: string[]
  metrics?: { value: string; label: string }[]
  images?: string[]
  /** Photos with optional captions; shown as a swipeable grid with tap-to-fullscreen. */
  gallery?: { src: string; caption?: string }[]
}
export type BrandContent = {
  key: BrandKey
  name: string
  tagline: string
  headline: string
  intro: string
  heroImage: string | null
  blocks: BrandBlock[]
}

const P = (path: string, origin: string) => `${origin}${path}`

export function brandContent(key: BrandKey, origin: string): BrandContent {
  const img = (path: string) => P(path, origin)
  switch (key) {
    case 'fiftyfridays':
      return {
        key,
        name: 'FIFTY FRIDAYS',
        tagline: 'By Fifty Hospitality · Houston',
        headline: 'Every Friday at Supreme.',
        intro: 'Pick your Friday to RSVP, buy admission or reserve a section. 18+ to enter, 21+ to drink. Valid ID required.',
        heroImage: img('/images/brands/5ifty-fridays-og.png'),
        blocks: [
          { id: 'sections', kicker: 'Sections', paragraphs: ['The reservation fee holds your section. Bottles are not included: each section has a 2 to 5 bottle minimum, bought at the venue. Taxes, gratuity and venue charges may apply.'] },
          { id: 'venue', kicker: 'Where', items: [{ label: 'Supreme', sub: '1515 Pease St, Houston, TX 77002' }] },
          { id: 'property', paragraphs: ['Hosted by FIFTY FRIDAYS by Fifty Hospitality. Tickets powered by LoveNRnB.'] },
        ],
      }
    case 'baldkittyfridays':
      return {
        key,
        name: 'Bald Kitty Fridays',
        tagline: 'DJEZE & Friends · Houston',
        headline: 'Fridays at Bald Kitty.',
        intro: 'Home of DJEZE & Friends: curated nightlife and DJ experiences at Bald Kitty in Houston. Strictly 21+.',
        heroImage: img('/images/artists/djeze.jpg'),
        blocks: [
          {
            id: 'what',
            kicker: 'The Night',
            paragraphs: [
              'DJEZE brings friends behind the decks at Bald Kitty. Guest DJs are announced on each event.',
              'Strictly 21+ with valid ID. Capacity is limited, so tickets can sell out.',
            ],
          },
          { id: 'venue', kicker: 'Where', items: [{ label: 'Bald Kitty', sub: 'Houston, TX' }] },
          { id: 'property', paragraphs: ['Hosted by DJEZE & Friends. Tickets powered by LoveNRnB.'] },
        ],
      }
    case 'live':
      return {
        key,
        name: 'LoveNRnB Live',
        tagline: 'Concerts & DJ Experiences',
        headline: 'The Concert Party Experience.',
        intro: 'Our traveling concert and nightlife experience, bringing R&B artists and unforgettable nights to cities across the country.',
        heroImage: img('/images/hero-concert.jpg'),
        blocks: [
          {
            id: 'what',
            kicker: 'What It Is',
            paragraphs: [
              'LoveNRnB Live is a traveling R&B concert and party experience, blending the energy of a nightlife event with the soul of a live music performance.',
              'Think intimate venue, top tier sound, R&B artists performing live alongside DJ sets that keep the energy going all night.',
              'After proving the concept in Houston, we’re taking it on the road. More cities to be announced.',
            ],
          },
          {
            id: 'format',
            kicker: 'The Format',
            items: [
              { label: '01  DJ Sets', sub: 'High energy DJ performances setting the tone before artists hit the stage.' },
              { label: '02  Live Performance', sub: 'Intimate live artist performances in a concert-party format unlike any other.' },
              { label: '03  Nightlife', sub: 'The party continues. R&B, good people, and unforgettable moments.' },
            ],
          },
          {
            id: 'sxsw',
            kicker: 'Austin, TX · March 2027',
            title: 'LoveNRnB at SXSW 2027',
            chips: ['Official Music Showcase Presenter'],
            paragraphs: [
              'LoveNRnB is officially headed to South by Southwest as an Official Music Showcase Presenter. A curated showcase of emerging R&B talent, fresh sounds, and artists shaping the future of the genre.',
            ],
          },
        ],
      }
    case 'fest':
      return {
        key,
        name: 'LoveNRnB Fest',
        tagline: 'The festival experience',
        headline: 'The Houston R&B Festival.',
        intro: 'Our flagship annual festival experience. Live music, rising talent, and R&B culture — all in Houston.',
        heroImage: img('/images/fest-jacquees-stage.jpg'),
        blocks: [
          {
            id: 'recap',
            kicker: '2026 Recap · November 21, 2026 · Rich’s Houston',
            title: 'Houston, Y’all Showed Out.',
            metrics: [
              { value: '1,000+', label: 'Attendees' },
              { value: '1M+', label: 'Social Media Views' },
              { value: '8+', label: 'Performers' },
            ],
            images: [
              '/images/fest-jacquees-jump.jpg',
              '/images/fest-jacquees-stage2.jpg',
              '/images/fest-jacquees-stage.jpg',
              '/images/fest-kaash-crowd.jpg',
              '/images/fest-sunnyside-carro.jpg',
              '/images/fest-fans-selfie.jpg',
              '/images/elmusico-fest.jpg',
              '/images/hero-concert.jpg',
            ].map(img),
          },
          {
            id: 'artists',
            kicker: '2026 Lineup',
            title: 'The Artists',
            items: [
              { label: 'Jacquees', value: 'Headliner' },
              { label: 'Kaash Paige', value: 'Featured Artist' },
              { label: 'Aaron Page', value: 'Live Performance' },
              { label: 'Bōlají', value: 'Live Performance' },
              { label: 'Shelby Ruger', value: 'Live Performance' },
              { label: 'K2icyy', value: 'Live Performance' },
              { label: 'SAMKNIGHT', value: 'Live Performance' },
              { label: 'Sunnyside & Carro', value: 'Live Performance' },
            ],
          },
          {
            id: 'next',
            kicker: 'What’s Next',
            title: 'Fest 2027.',
            paragraphs: ['LoveNRnB Fest returns to Houston in 2027. Be the first to know when tickets drop, the lineup drops, and everything in between.'],
          },
        ],
      }
    case 'offthewall':
      return {
        key,
        name: 'OffTheWall',
        tagline: 'Music. Dancing. Energy.',
        headline: 'Too Much Swag.',
        intro: 'Real music. Real people. Real parties. From Hip-Hop and R&B to Bounce, Afrobeats, Dancehall, House and everything in between. Come as you are, bring your energy and get OffTheWall. Everyone is welcome. 21+.',
        heroImage: img('/images/offthewall-logo.png'),
        blocks: [
          { id: 'genres', chips: ['Hip-Hop', 'R&B', 'Bounce', 'Afrobeats', 'Dancehall', 'House', 'Dance Music'] },
          {
            id: 'about',
            kicker: 'We’re Bringing',
            paragraphs: [
              'OffTheWall is for the people who love good music, aren’t afraid to dance and know how to have a good time. We’re bringing different cultures, communities and sounds together on one dance floor.',
              'No standing around trying to look cool. No egos. No boundaries between genres. Just good energy, good people and undeniable swag.',
              'We don’t do ordinary nights. We get OffTheWall. A sister company to LoveNRnB.',
            ],
            items: [
              { label: 'The Music', value: 'Hip-Hop · R&B · Bounce · Afrobeats · Dancehall · House' },
              { label: 'The Vibe', value: 'Swag. Movement. No egos. All genres. All people.' },
            ],
          },
          {
            id: 'sounds',
            kicker: 'Different Sounds',
            items: [
              { label: 'Drake vs. Kanye West', value: 'OffTheWall × LoveNRnB', sub: 'Two of the greatest catalogs in Hip-Hop. One dance floor. One undeniable night.', badge: 'Collab Experience' },
              { label: 'LoveNRnB Fest Official Afterparty', value: 'OffTheWall × LoveNRnB', sub: 'Two brands bringing people together through music, culture and unforgettable nights.', badge: 'Festival Afterparty' },
              { label: 'Concert Afterparties', value: 'OffTheWall', sub: 'The energy doesn’t stop when the show ends. Official afterparties for major tours and concerts.', badge: 'Afterparty' },
            ],
          },
          {
            id: 'recap-drake-vs-kanye',
            kicker: 'Recap · Drake vs. Kanye · The Battle Night',
            images: ['01', '02', '03', '04', '05', '06', '07'].map((n) => img(`/images/offthewall/drake-vs-kanye/img-${n}.jpg`)),
          },
          {
            id: 'recap-past-events',
            kicker: 'Recap · Past Events · OffTheWall',
            images: ['01', '02', '03', '04', '05', '06', '07', '08', '09'].map((n) => img(`/images/offthewall/past-events/img-${n}.jpg`)),
          },
        ],
      }
    case 'closequarterz':
      return {
        key,
        name: 'Close Quarterz',
        tagline: 'Live performances',
        headline: 'Up close. Unfiltered. Unforgettable.',
        intro: 'An in-person music experience blending live artists and DJs in Houston. Only a few will witness in person.',
        heroImage: img('/images/cq-og.jpg'),
        blocks: [
          {
            id: 'discover',
            kicker: 'Artist Sessions · DJ Sessions',
            title: 'Your next favorite artist.',
            paragraphs: ['Discover independent talent and experience music differently. Close Quarterz is where the culture finds its next chapter.'],
            chips: ['R&B', 'Hip-Hop', 'Afrobeats', 'Soul', 'Jazz'],
          },
          { id: 'property', paragraphs: ['A LoveNRnB property.'] },
        ],
      }
  }
}

export const BRAND_KEYS: BrandKey[] = ['live', 'fest', 'offthewall', 'closequarterz', 'baldkittyfridays', 'fiftyfridays']
