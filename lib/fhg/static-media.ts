import type { OwnerSlug } from './brands'

/**
 * Photos written into the brand websites' code (not in the database). Add one here only when it is on a brand
 * page; photos added through Brand pages or Website content in the admin are picked up on their own.
 */
export type StaticAlbum = { slug: string; title: string; brand: OwnerSlug; date?: string; venue?: string; city?: string; description?: string; photos: { src: string; alt: string }[] }

export const FEST_ALBUM = { slug: 'lovenrnb-fest-2026', title: 'LoveNRnB Fest 2026', brand: 'lovenrnb' as const, date: '2026-11-21', venue: 'Rich’s Houston', city: 'Houston' }

export const STATIC_ALBUMS: StaticAlbum[] = [
  {
    slug: 'lovenrnb-valentines', title: "LoveNRnB: The Valentine's Experience", brand: 'lovenrnb',
    photos: [
      { src: '/images/valentines-selfie.jpg', alt: 'Friends taking a selfie under blue and red light at a LoveNRnB event' },
      { src: '/images/valentines-crowd.jpg', alt: 'Guests posing on the floor at a LoveNRnB event' },
      { src: '/images/valentines-red-dress.jpg', alt: 'Guest in a red satin dress looking over her shoulder at a LoveNRnB event' },
      { src: '/images/valentines-heart-hands.webp', alt: "Guest in a black dress making a heart with her hands at LoveNRnB Valentine's" },
      { src: '/images/valentines-photo-booth-red-black.webp', alt: "Four friends in red and black dresses at the LoveNRnB Valentine's photo wall" },
      { src: '/images/valentines-girls-drinks.webp', alt: "Friends posing with drinks at LoveNRnB Valentine's" },
      { src: '/images/valentines-group-guys.webp', alt: "Group of friends dressed up in black and blue at LoveNRnB Valentine's" },
      { src: '/images/valentines-dance-floor.webp', alt: "Packed dance floor at LoveNRnB Valentine's" },
    ],
  },
  {
    slug: 'offthewall-past-events', title: 'OFFTHEWALL: Past Events', brand: 'offthewall',
    photos: [
      { src: '/images/events/beyonce-vs-rihanna/img-03.jpg', alt: 'Two guests at an OFFTHEWALL night' },
      { src: '/images/events/beyonce-vs-rihanna/img-04.jpg', alt: 'Three friends at an OFFTHEWALL night' },
    ],
  },
  {
    slug: 'fifty-fridays-at-supreme', title: '5IFTY Fridays at Supreme', brand: 'fifty-fridays', venue: 'Supreme', city: 'Houston',
    description: 'Stills from the 5IFTY Fridays film.',
    photos: [
      { src: '/images/fiftyhospitality/fridays-01.jpg', alt: 'Bottle and sparklers held over a packed crowd at Supreme' },
      { src: '/images/fiftyhospitality/fridays-02.jpg', alt: 'Sparklers and the Supreme sign held over the crowd' },
      { src: '/images/fiftyhospitality/fridays-03.jpg', alt: 'Bottle presentation with sparklers at Supreme' },
      { src: '/images/fiftyhospitality/fridays-04.jpg', alt: 'Guest laughing in the crowd at Supreme, in black and white' },
      { src: '/images/fiftyhospitality/fridays-05.jpg', alt: 'Two guests posing together at Supreme' },
      { src: '/images/fiftyhospitality/fridays-06.jpg', alt: 'Sparklers in the air as confetti falls at Supreme' },
    ],
  },
]

/** The same photo saved under two file names. The second name is treated as the first. */
export const SAME_PHOTO: Record<string, string> = {
  '/images/events/beyonce-vs-rihanna/img-01.jpg': '/images/offthewall/past-events/img-03.jpg',
  '/images/events/beyonce-vs-rihanna/img-02.jpg': '/images/offthewall/past-events/img-02.jpg',
}

/** Session flyers and other artwork that must never show up as photography. */
export const NOT_PHOTOS = [/^\/images\/closequarterz\/upcoming\//, /logo/i, /-og\.(png|jpe?g)$/, /^\/images\/(brands|sponsors|artists)\//]

/** Strongest shots, in the order the homepage uses them. An admin's homepage picks replace this list. */
export const HOMEPAGE_PHOTOS = [
  '/images/fest-kaash-crowd.jpg', '/images/fest-jacquees-stage.jpg', '/images/offthewall/drake-vs-kanye/img-01.jpg', '/images/fiftyhospitality/fridays-01.jpg',
  '/images/valentines-red-dress.jpg', '/images/fest-jacquees-jump.jpg', '/images/offthewall/past-events/img-08.jpg', '/images/fest-sunnyside-carro.jpg',
  '/images/fest-fans-selfie.jpg', '/images/offthewall/past-events/img-02.jpg', '/images/valentines-dance-floor.webp', '/images/fiftyhospitality/fridays-02.jpg',
]

export const FRIDAYS_FILM = {
  file: '/images/brands/fifty-fridays-promo-hd.mp4', poster: '/images/brands/fifty-fridays-promo-hd.jpg', title: '5IFTY Fridays at Supreme',
}
