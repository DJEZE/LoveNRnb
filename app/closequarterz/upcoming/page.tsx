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
  },
  {
    img: '/images/closequarterz/upcoming/davestateofmind.png',
    label: 'Performing Live',
    name: 'DaveStateOfMind',
    type: 'Artist Session',
  },
  {
    img: '/images/closequarterz/upcoming/ep11-early-morning-dj.png',
    label: 'Episode 11',
    name: 'The Early Morning DJ',
    type: 'DJ Session',
  },
  {
    img: '/images/closequarterz/upcoming/ep12-dj-danny.jpg',
    label: 'Episode 12 · July 29th',
    name: 'DJ Danny',
    type: 'DJ Session',
  },
  {
    img: '/images/closequarterz/upcoming/sunnyside.jpg',
    label: 'Performing Live · July 29th',
    name: 'Sunnyside',
    type: 'Artist Session',
  },
  {
    img: '/images/closequarterz/upcoming/ep13-joel-andres.jpg',
    label: 'Episode 13 · August 12th',
    name: 'Joel Andres',
    type: 'Artist Session',
  },
  {
    img: '/images/closequarterz/upcoming/ttbby.jpg',
    label: 'Performing Live · August 12th',
    name: 'TTBBY',
    type: 'Artist Session',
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
                  <p className="font-body text-2xs text-white/40 mt-0.5">{r.type}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
