import React from 'react'
import type { PublicPerformer } from '@/lib/tickets/performers'
import { usableExternalUrl } from '@/lib/tickets/posh'

export function EventLineup({ performers }: { performers: PublicPerformer[] }) {
  if (performers.length === 0) return null
  return (
    <section className="mt-8 border-t border-white/10 pt-8">
      <h2 className="mb-4 font-body text-xs uppercase tracking-[0.22em] text-white/50">Lineup</h2>
      <ul className="flex gap-4 overflow-x-auto pb-2">
        {performers.map((person) => {
          const linkUrl = usableExternalUrl(person.linkUrl)
          const photoUrl = usableExternalUrl(person.photoUrl)
          const card = (
            <>
              <span className="block h-28 w-28 overflow-hidden bg-white/10">
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center font-display text-2xl text-white/40">{person.name.slice(0, 1)}</span>
                )}
              </span>
              <span className="mt-2 block font-body text-sm text-white">{person.name}</span>
              <span className="block font-body text-xs text-white/50">{person.role}</span>
              {linkUrl ? <span className="mt-1 block font-body text-[10px] uppercase tracking-[0.14em] text-white/60">More info</span> : null}
            </>
          )
          return (
            <li key={person.id} className="w-28 shrink-0">
              {linkUrl ? (
                <a href={linkUrl} target="_blank" rel="noopener noreferrer" className="block">
                  {card}
                </a>
              ) : (
                <div>{card}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
