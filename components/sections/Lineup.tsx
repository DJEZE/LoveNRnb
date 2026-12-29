'use client'

import Image from 'next/image'
import { motion } from 'framer-motion'
import { Instagram } from 'lucide-react'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { StaggerContainer, staggerChild } from '@/components/ui/Stagger'
import { cn } from '@/lib/utils'
import { FESTIVAL_TICKETS_HREF } from '@/lib/site-links'
import type { Artist } from '@/lib/types'

interface LineupProps {
  artists: Artist[]
  eventName: string
  showAll?: boolean
}

function HeadlinerCard({ artist }: { artist: Artist }) {
  return (
    <motion.div
      variants={staggerChild}
      className="relative col-span-full overflow-hidden group"
      style={{ aspectRatio: '16/9' }}
    >
      {artist.tba ? (
        // TBA headliner — pure black with gold treatment
        <div className="absolute inset-0 bg-surface-2 flex flex-col items-center justify-center gap-6 border border-white/10">
          <div
            className="absolute inset-0 opacity-5"
            style={{
              backgroundImage: `repeating-linear-gradient(-45deg, #CC0000 0px, #CC0000 1px, transparent 1px, transparent 50px)`,
            }}
          />
          <p className="font-body text-xs text-gold uppercase tracking-[0.3em] relative z-10">Performing Live</p>
          <p
            className="font-display font-black uppercase text-white/20 relative z-10"
            style={{ fontSize: 'clamp(4rem, 12vw, 12rem)', lineHeight: '0.9', letterSpacing: '-0.03em' }}
          >
            To Be<br />Announced
          </p>
          <a
            href="https://instagram.com/lovenrnbfest"
            target="_blank"
            rel="noopener noreferrer"
            className="relative z-10 flex items-center gap-2 font-body text-xs text-gold uppercase tracking-[0.2em] hover:text-gold-light transition-colors"
          >
            <Instagram size={13} strokeWidth={1.5} />
            Follow @lovenrnbfest for the reveal
          </a>
        </div>
      ) : (
        <>
          <Image
            src={artist.image}
            alt={artist.name}
            fill
            className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
            priority
            sizes="100vw"
          />
          <div className="absolute inset-0 artist-overlay" />
          <div className="absolute bottom-0 left-0 right-0 p-8 lg:p-12 flex items-end justify-between">
            <div>
              <h3
                className="font-display font-black uppercase text-white leading-none"
                style={{ fontSize: 'clamp(3.5rem, 9vw, 9rem)', letterSpacing: '-0.03em' }}
              >
                {artist.name}
              </h3>
            </div>
            {artist.instagram && (
              <a
                href={artist.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-white/60 hover:text-white transition-colors text-xs uppercase tracking-widest"
              >
                <Instagram size={14} strokeWidth={1.5} />
              </a>
            )}
          </div>
        </>
      )}
    </motion.div>
  )
}

function RisingStarCard({ artist, showSpotify }: { artist: Artist; showSpotify?: boolean }) {
  return (
    <motion.div variants={staggerChild} className="flex flex-col gap-4">
      {/* Photo */}
      <div className="relative overflow-hidden group" style={{ aspectRatio: '4/5' }}>
        <Image
          src={artist.image}
          alt={artist.name}
          fill
          className="object-cover object-top group-hover:scale-105 transition-transform duration-700"
          sizes="(max-width: 768px) 50vw, 33vw"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        <div className="absolute bottom-0 left-0 w-0 group-hover:w-full h-0.5 bg-gold transition-all duration-500" />
        {artist.instagram && (
          <a
            href={artist.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 hover:text-gold"
          >
            <Instagram size={13} strokeWidth={1.5} />
          </a>
        )}
      </div>

      {/* Info */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-body text-2xs text-gold uppercase tracking-[0.25em] mb-1">Houston Rising Star</p>
          <h3 className="font-display font-black uppercase text-white leading-none text-xl lg:text-2xl">
            {artist.name}
          </h3>
        </div>
        {artist.instagram && (
          <a
            href={artist.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 text-white/30 hover:text-gold transition-colors flex-shrink-0"
          >
            <Instagram size={15} strokeWidth={1.5} />
          </a>
        )}
      </div>

      {/* Spotify embed */}
      {showSpotify && artist.spotify && (
        <iframe
          title={`${artist.name} on Spotify`}
          loading="lazy"
          src={`https://open.spotify.com/embed/artist/${artist.spotify}?utm_source=generator`}
          width="100%"
          height="152"
          frameBorder="0"
          allowFullScreen
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          style={{ borderRadius: '8px' }}
        />
      )}
    </motion.div>
  )
}

function ArtistCard({ artist }: { artist: Artist }) {
  if (artist.tba) {
    return (
      <motion.div
        variants={staggerChild}
        className="relative overflow-hidden bg-surface-2 border border-white/10 flex flex-col items-center justify-center group"
        style={{ aspectRatio: '3/4' }}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="font-display font-black text-white/5 uppercase select-none"
            style={{ fontSize: 'clamp(5rem, 12vw, 10rem)', letterSpacing: '-0.02em' }}
          >
            TBA
          </span>
        </div>
        <div className="relative z-10 flex flex-col items-center gap-3 px-6 text-center">
          <div className="w-12 h-12 border border-dashed border-white/20 flex items-center justify-center">
            <span className="font-display font-black text-white/20 text-2xl">?</span>
          </div>
          <p className="font-body text-2xs text-white/40 uppercase tracking-[0.25em]">Coming Soon</p>
        </div>
        {/* Gold bottom border on hover */}
        <div className="absolute bottom-0 left-0 w-0 group-hover:w-full h-0.5 bg-gold transition-all duration-500" />
      </motion.div>
    )
  }

  return (
    <motion.div
      variants={staggerChild}
      className="relative overflow-hidden group cursor-pointer"
      style={{ aspectRatio: '3/4' }}
    >
      <Image
        src={artist.image}
        alt={artist.name}
        fill
        className="object-cover object-top group-hover:scale-105 transition-transform duration-600"
        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
      />
      <div className="absolute inset-0 artist-overlay" />

      {/* Info overlay */}
      <div className="absolute bottom-0 left-0 right-0 p-5 lg:p-6">
        <p className={cn(
          'font-body text-2xs uppercase tracking-[0.25em] mb-1.5',
          artist.role === 'featured' || artist.role === 'rising' ? 'text-gold' : 'text-white/50'
        )}>
          {artist.role === 'featured' ? 'Featured' : artist.role === 'rising' ? 'Houston Rising Star' : artist.role === 'dj' ? 'DJ' : artist.role === 'mc' ? 'MC' : 'Supporting'}
        </p>
        <h3 className="font-display font-black uppercase text-white leading-none text-2xl lg:text-3xl">
          {artist.name}
        </h3>
        <p className="font-body text-xs text-white/50 mt-1 uppercase tracking-wide">{artist.genre}</p>
      </div>

      {/* Instagram on hover */}
      {artist.instagram && (
        <a
          href={artist.instagram}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 hover:text-gold"
        >
          <Instagram size={14} strokeWidth={1.5} />
        </a>
      )}

      {/* Gold bottom line */}
      <div className="absolute bottom-0 left-0 w-0 group-hover:w-full h-0.5 bg-gold transition-all duration-500" />
    </motion.div>
  )
}

export function Lineup({ artists, eventName, showAll = false }: LineupProps) {
  // The lineup page has no other title.
  const Heading = showAll ? 'h1' : 'h2'
  const headliner = artists.find((a) => a.role === 'headliner')
  const featured = artists.filter((a) => a.role === 'featured')
  const rising = artists.filter((a) => a.role === 'rising')
  const djs = artists.filter((a) => a.role === 'dj')
  const mcs = artists.filter((a) => a.role === 'mc')

  return (
    <section id="lineup" className="bg-black">
      <div className="w-full h-px bg-white/10" />

      {/* Section header */}
      <div className="container mx-auto px-6">
        <AnimatedSection className="flex items-end justify-between py-10 lg:py-14">
          <div>
            <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-3">
              The Sound of {eventName}
            </p>
            <Heading
              className="font-display font-black uppercase text-white leading-none"
              style={{ fontSize: 'clamp(4rem, 10vw, 10rem)', letterSpacing: '-0.03em' }}
            >
              The Lineup
            </Heading>
          </div>
          <p className="font-body text-xs text-white/40 uppercase tracking-[0.2em] hidden lg:block pb-3">
            More Artists Coming Soon
          </p>
        </AnimatedSection>
      </div>

      <div className="w-full h-px bg-white/10" />

      {/* ── Headliner ── */}
      <StaggerContainer className="container mx-auto px-6 pt-8 lg:pt-10 pb-8 lg:pb-12">
        <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">
          Performing Live
        </p>
        <div className="grid grid-cols-1 gap-4 lg:gap-5">
          {headliner && <HeadlinerCard artist={headliner} />}
        </div>
        {featured.filter((a) => !a.tba).length > 0 && (
          <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-5">
            {featured.filter((a) => !a.tba).map((artist) => (
              <div key={artist.id} className="flex flex-col gap-3">
                <ArtistCard artist={artist} />
                {showAll && artist.spotify && (
                  <iframe
          title={`${artist.name} on Spotify`}
          loading="lazy"
                    src={`https://open.spotify.com/embed/artist/${artist.spotify}?utm_source=generator`}
                    width="100%"
                    height="152"
                    frameBorder="0"
                    allowFullScreen
                    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    style={{ borderRadius: '8px' }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </StaggerContainer>

      {/* ── Houston Rising Stars ── */}
      {rising.length > 0 && (
        <StaggerContainer className="container mx-auto px-6 pb-8 lg:pb-12">
          <div className="w-full h-px bg-white/10 mb-8" />
          <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-8">Houston Rising Stars</p>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 lg:gap-6 max-w-6xl">
            {rising.map((artist) => <RisingStarCard key={artist.id} artist={artist} showSpotify={showAll} />)}
          </div>
        </StaggerContainer>
      )}

      {/* ── DJs ── (lineup page only) */}
      {showAll && djs.length > 0 && (
        <StaggerContainer className="container mx-auto px-6 pb-8 lg:pb-12">
          <div className="w-full h-px bg-white/10 mb-8" />
          <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">DJs</p>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-5">
            {djs.map((dj) => <ArtistCard key={dj.id} artist={dj} />)}
          </div>
        </StaggerContainer>
      )}

      {/* ── MCs ── (lineup page only) */}
      {showAll && mcs.length > 0 && (
        <StaggerContainer className="container mx-auto px-6 pb-8 lg:pb-12">
          <div className="w-full h-px bg-white/10 mb-8" />
          <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-6">MC</p>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-5">
            {mcs.map((mc) => <ArtistCard key={mc.id} artist={mc} />)}
          </div>
        </StaggerContainer>
      )}

      {/* More announcements CTA */}
      <div className="container mx-auto px-6 pb-10">
        <div className="w-full h-px bg-white/10 mb-10" />
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="font-body text-2xs text-gold uppercase tracking-[0.3em] mb-4">
            More Artist Announcements Coming Soon
          </p>
          <p className="font-body text-sm text-white/40 leading-relaxed mb-8">
            Get ready for a night celebrating the sounds of R&amp;B — established talent, emerging voices, and artists representing the next generation of music. From unforgettable live performances to the DJs setting the mood, every moment is designed for the R&amp;B lovers.
          </p>
          <a
            href={FESTIVAL_TICKETS_HREF}
            className="inline-flex items-center justify-center h-12 px-10 font-body text-xs font-semibold uppercase tracking-[0.2em] text-white bg-gold hover:bg-gold-light transition-colors duration-200"
          >
            Get Tickets
          </a>
        </div>
        <div className="w-full h-px bg-white/10 mb-6" />
        <p className="font-body text-xs text-white/30 uppercase tracking-[0.2em] text-center">
          Lineup subject to change · Follow{' '}
          <a href="https://instagram.com/lovenrnbfest" target="_blank" rel="noopener noreferrer"
            className="text-gold hover:text-gold-light transition-colors">
            @lovenrnbfest
          </a>{' '}
          for official announcements
        </p>
      </div>

      <div className="w-full h-px bg-white/10" />
    </section>
  )
}
