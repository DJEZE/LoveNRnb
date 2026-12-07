'use client'

import { useEffect, useRef, useState } from 'react'
import { MarketingPreferenceFields } from '@/components/account/MarketingPreferenceFields'

type Profile = {
  birthday: string
  instagram: string
  tiktok: string
}

type Marketing = { email: boolean; sms: boolean }

const inputClass = 'h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white placeholder:text-zinc-600 focus:border-zinc-400 focus:outline-none'

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile>({ birthday: '', instagram: '', tiktok: '' })
  const [marketing, setMarketing] = useState<Marketing | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    fetch('/api/auth/customer/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((d: { customer: { birthday?: string | null; instagram?: string | null; tiktok?: string | null; marketingEmail?: boolean; marketingSms?: boolean; marketingKnown?: boolean } | null }) => {
        if (!d.customer) return
        setProfile({
          birthday: d.customer.birthday ?? '',
          instagram: d.customer.instagram ?? '',
          tiktok: d.customer.tiktok ?? '',
        })
        if (d.customer.marketingKnown === false) return
        setMarketing({
          email: d.customer.marketingEmail === true,
          sms: d.customer.marketingSms === true,
        })
      })
      .catch(() => {})
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setSaved(false)
    if (saveTimer.current) clearTimeout(saveTimer.current)
    try {
      const res = await fetch('/api/auth/customer/me', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          birthday: profile.birthday || null,
          instagram: profile.instagram || null,
          tiktok: profile.tiktok || null,
          ...(marketing ? { marketingEmail: marketing.email, marketingSms: marketing.sms } : {}),
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string }
        setError(data.error ?? 'Could not save profile.')
        return
      }
      setSaved(true)
      saveTimer.current = setTimeout(() => setSaved(false), 3000)
    } catch {
      setError('Could not save profile.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="px-5 pt-6 pb-10 max-w-lg">
      <div className="mb-8">
        <p className="font-body text-xs uppercase tracking-[0.2em] text-zinc-500 mb-1">My Account</p>
        <h1 className="font-display font-black uppercase text-3xl text-white leading-tight">Profile</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section>
          <h2 className="mb-3 font-body text-xs uppercase tracking-[0.18em] text-zinc-500">About you</h2>
          <div className="space-y-1">
            <label className="block font-body text-xs text-zinc-400" htmlFor="birthday">
              Date of birth
            </label>
            <input
              id="birthday"
              type="date"
              value={profile.birthday}
              onChange={(e) => setProfile((p) => ({ ...p, birthday: e.target.value }))}
              max={new Date().toISOString().slice(0, 10)}
              className={inputClass}
              style={{ colorScheme: 'dark' }}
            />
          </div>
        </section>

        <section>
          <h2 className="mb-3 font-body text-xs uppercase tracking-[0.18em] text-zinc-500">Social media</h2>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="block font-body text-xs text-zinc-400" htmlFor="instagram">
                Instagram
              </label>
              <div className="flex">
                <span className="flex h-11 items-center border border-r-0 border-zinc-700 bg-zinc-800 px-3 font-body text-sm text-zinc-500">@</span>
                <input
                  id="instagram"
                  type="text"
                  value={profile.instagram}
                  onChange={(e) => setProfile((p) => ({ ...p, instagram: e.target.value.replace(/^@/, '') }))}
                  placeholder="yourhandle"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={`${inputClass} flex-1`}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-body text-xs text-zinc-400" htmlFor="tiktok">
                TikTok
              </label>
              <div className="flex">
                <span className="flex h-11 items-center border border-r-0 border-zinc-700 bg-zinc-800 px-3 font-body text-sm text-zinc-500">@</span>
                <input
                  id="tiktok"
                  type="text"
                  value={profile.tiktok}
                  onChange={(e) => setProfile((p) => ({ ...p, tiktok: e.target.value.replace(/^@/, '') }))}
                  placeholder="yourhandle"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={`${inputClass} flex-1`}
                />
              </div>
            </div>
          </div>
        </section>

        {marketing ? (
          <MarketingPreferenceFields
            idPrefix="marketing-page"
            email={marketing.email}
            sms={marketing.sms}
            onEmail={(email) => setMarketing((current) => current ? { ...current, email } : current)}
            onSms={(sms) => setMarketing((current) => current ? { ...current, sms } : current)}
          />
        ) : null}

        {error ? (
          <p className="font-body text-sm text-[#CC0000]" role="alert">{error}</p>
        ) : null}

        <button
          type="submit"
          disabled={saving}
          className="h-11 w-full bg-white font-body text-sm font-semibold text-black disabled:opacity-50"
        >
          {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save profile'}
        </button>
      </form>
    </div>
  )
}
