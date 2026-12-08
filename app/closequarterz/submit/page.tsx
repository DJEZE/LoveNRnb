'use client'

import { useState } from 'react'

const GENRES = ['R&B', 'Hip-Hop', 'Afrobeats', 'Soul', 'Rock', 'Electronic', 'Jazz', 'Dancehall', 'Pop', 'Other']

export default function SubmitPage() {
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [selectedGenres, setSelectedGenres] = useState<string[]>([])

  function toggleGenre(g: string) {
    setSelectedGenres(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g])
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    const data = new FormData(e.currentTarget)
    const body = {
      name: data.get('name'),
      email: data.get('email'),
      type: data.get('type'),
      city: data.get('city'),
      genres: selectedGenres,
      instagramUrl: data.get('instagramUrl'),
      youtubeUrl: data.get('youtubeUrl'),
      spotifyUrl: data.get('spotifyUrl'),
      bio: data.get('bio'),
      message: data.get('message'),
    }
    try {
      const res = await fetch('/api/closequarterz/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (res.ok) setSubmitted(true)
    } finally {
      setLoading(false)
    }
  }

  if (submitted) {
    return (
      <main className="pt-16 min-h-screen flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <div className="w-12 h-12 border border-cq mx-auto mb-8 flex items-center justify-center">
            <svg className="w-5 h-5 text-cq" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="font-display text-3xl font-black uppercase mb-4">Received.</h2>
          <p className="font-body text-sm text-white/50 leading-relaxed">
            We review every submission and reach out to artists we'd like to record. If it's a fit, you'll hear from us.
          </p>
        </div>
      </main>
    )
  }

  return (
    <main className="pt-16">
      <section className="max-w-2xl mx-auto px-4 pt-20 pb-32">
        <p className="font-body text-2xs uppercase tracking-[0.3em] text-cq mb-4">Artists & DJs</p>
        <h1 className="font-display text-5xl md:text-6xl font-black uppercase leading-none mb-6">
          Submit
        </h1>
        <p className="font-body text-base text-white/40 leading-relaxed mb-16 max-w-md">
          Apply to be featured on Close Quarterz. We record live sessions and DJ sets with independent talent. If it's a match, we'll reach out.
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Type */}
          <div>
            <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-3">I am a</label>
            <div className="flex gap-3">
              {['Artist', 'DJ', 'Band'].map(t => (
                <label key={t} className="flex-1 cursor-pointer">
                  <input type="radio" name="type" value={t.toLowerCase()} required className="sr-only peer" />
                  <div className="border border-white/10 peer-checked:border-cq peer-checked:text-cq h-11 flex items-center justify-center font-body text-sm uppercase tracking-[0.15em] text-white/40 transition-colors cursor-pointer">
                    {t}
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Name / Artist Name *</label>
              <input name="name" type="text" required className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors" placeholder="Your artist name" />
            </div>
            <div>
              <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Email *</label>
              <input name="email" type="email" required className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors" placeholder="your@email.com" />
            </div>
          </div>

          <div>
            <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">City</label>
            <input name="city" type="text" className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors" placeholder="City, State" />
          </div>

          {/* Genres */}
          <div>
            <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-3">Genres</label>
            <div className="flex flex-wrap gap-2">
              {GENRES.map(g => (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleGenre(g)}
                  className={`px-4 h-9 font-body text-xs uppercase tracking-[0.12em] border transition-colors ${
                    selectedGenres.includes(g)
                      ? 'border-cq text-cq bg-cq/10'
                      : 'border-white/10 text-white/40 hover:border-white/25'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Links */}
          <div className="space-y-4">
            <p className="font-body text-xs uppercase tracking-[0.15em] text-white/40">Your links</p>
            <input name="instagramUrl" type="url" className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors" placeholder="Instagram URL" />
            <input name="youtubeUrl" type="url" className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors" placeholder="YouTube URL" />
            <input name="spotifyUrl" type="url" className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 h-12 font-body text-sm text-white placeholder:text-white/20 transition-colors" placeholder="Spotify URL" />
          </div>

          <div>
            <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Bio</label>
            <textarea name="bio" rows={4} className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 py-3 font-body text-sm text-white placeholder:text-white/20 transition-colors resize-none" placeholder="Tell us about yourself and your music..." />
          </div>

          <div>
            <label className="block font-body text-xs uppercase tracking-[0.15em] text-white/40 mb-2">Anything else?</label>
            <textarea name="message" rows={3} className="w-full bg-white/[0.04] border border-white/10 focus:border-cq/50 outline-none px-4 py-3 font-body text-sm text-white placeholder:text-white/20 transition-colors resize-none" placeholder="Why Close Quarterz? What makes this session compelling?" />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 font-body text-sm uppercase tracking-[0.2em] text-black bg-cq hover:bg-cq-light disabled:opacity-50 transition-colors"
          >
            {loading ? 'Submitting…' : 'Submit Application'}
          </button>

          <p className="font-body text-xs text-white/20 text-center">
            We review every submission. If it's a fit, we'll be in touch.
          </p>
        </form>
      </section>
    </main>
  )
}
