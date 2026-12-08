import type { Metadata } from 'next'
import Image from 'next/image'

export const metadata: Metadata = {
  title: 'Upcoming',
  description: 'Upcoming Close Quarterz recordings and live experiences.',
}

const RELEASES = [
  {
    img: '/images/closequarterz/upcoming/ep10-dj-indiana-jones.png',
    label: 'Episode 10',
    name: 'DJ Indiana Jones',
    type: 'DJ Session',
    instagram: 'https://www.instagram.com/onlyindianajones/',
  },
  {
    img: '/images/closequarterz/upcoming/davestateofmind.png',
    label: 'Performing Live',
    name: 'DaveStateOfMind',
    type: 'Artist Session',
    instagram: 'https://www.instagram.com/davestateofmind/',
  },
  {
    img: '/images/closequarterz/upcoming/ep11-early-morning-dj.png',
    label: 'Episode 11',
    name: 'The Early Morning DJ',
    type: 'DJ Session',
    instagram: 'https://www.instagram.com/adrianmarxis/',
  },
  {
    img: '/images/closequarterz/upcoming/ep12-dj-danny.jpg',
    label: 'Episode 12',
    name: 'DJ Danny',
    type: 'DJ Session',
    instagram: 'https://www.instagram.com/idjdanny/',
  },
  {
    img: '/images/closequarterz/upcoming/sunnyside.jpg',
    label: 'Performing Live',
    name: 'Sunnyside',
    type: 'Artist Session',
    instagram: 'https://www.instagram.com/sunnyside.offcl/',
  },
  {
    img: '/images/closequarterz/upcoming/ep13-joel-andres.jpg',
    label: 'Episode 13',
    name: 'Joel Andres',
    type: 'DJ Session',
    instagram: 'https://www.instagram.com/joelandresss/',
  },
  {
    img: '/images/closequarterz/upcoming/ttbby.jpg',
    label: 'Performing Live',
    name: 'TTBBY',
    type: 'Artist Session',
    instagram: 'https://www.instagram.com/ttbbyttbby_/',
  },
]

export default function UpcomingPage() {
  return (
    <main className="pt-28">
      <section className="max-w-7xl mx-auto px-4 pb-8">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Close Quarterz</p>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-none mb-4">
          Upcoming
        </h1>
        <p className="font-body text-base text-white/40 max-w-lg">
          Recorded and dropping soon.
        </p>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-12">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {RELEASES.map((r) => (
            <div key={r.name} className="group relative overflow-hidden">
              <div className="aspect-[3/4] relative overflow-hidden">
                <Image
                  src={r.img}
                  alt={r.name}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-3">
                  <p className="font-body text-2xs uppercase tracking-[0.15em] text-cq mb-0.5">{r.label}</p>
                  <p className="font-display text-sm font-black uppercase leading-tight text-white">{r.name}</p>
                  <div className="flex items-center justify-between mt-0.5">
                    <p className="font-body text-2xs text-white/40">{r.type}</p>
                    {r.instagram && (
                      <a href={r.instagram} target="_blank" rel="noopener noreferrer" className="font-body text-2xs text-white/50 hover:text-white transition-colors">
                        IG ↗
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
