'use client'

import { useEffect, useRef, useState } from 'react'
import { MarketingPreferenceFields } from '@/components/account/MarketingPreferenceFields'

type Profile = { birthday: string; instagram: string; tiktok: string }
type Marketing = { email: boolean; sms: boolean }

const inputClass = 'h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white placeholder:text-zinc-600 focus:border-zinc-400 focus:outline-none'

export function ProfileForm() {
  const [profile, setProfile] = useState<Profile>({ birthday: '', instagram: '', tiktok: '' })
  const [marketing, setMarketing] = useState<Marketing | null>(null)
  const [showOnGuestlist, setShowOnGuestlist] = useState(true)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    fetch('/api/auth/customer/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((d: { customer: { birthday?: string | null; instagram?: string | null; tiktok?: string | null; marketingEmail?: boolean; marketingSms?: boolean; marketingKnown?: boolean; showOnGuestlist?: boolean } | null }) => {
        if (!d.customer) return
        setProfile({
          birthday: d.customer.birthday ?? '',
          instagram: d.customer.instagram ?? '',
          tiktok: d.customer.tiktok ?? '',
        })
        if (typeof d.customer.showOnGuestlist === 'boolean') setShowOnGuestlist(d.customer.showOnGuestlist)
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
          showOnGuestlist,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string }
        setError(data.error ?? 'Could not save.')
        return
      }
      setSaved(true)
      saveTimer.current = setTimeout(() => setSaved(false), 3000)
    } catch {
      setError('Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <label className="block font-body text-xs text-zinc-400" htmlFor="birthday">Date of birth</label>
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

      <div className="space-y-1">
        <label className="block font-body text-xs text-zinc-400" htmlFor="instagram">Instagram</label>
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
        <label className="block font-body text-xs text-zinc-400" htmlFor="tiktok">TikTok</label>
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

      {marketing ? (
        <MarketingPreferenceFields
          email={marketing.email}
          sms={marketing.sms}
          onEmail={(email) => setMarketing((current) => current ? { ...current, email } : current)}
          onSms={(sms) => setMarketing((current) => current ? { ...current, sms } : current)}
        />
      ) : null}

      <label className="flex items-start gap-2 font-body text-sm text-zinc-300" htmlFor="show-on-guestlist">
        <input
          id="show-on-guestlist"
          type="checkbox"
          className="mt-1"
          checked={showOnGuestlist}
          onChange={(event) => setShowOnGuestlist(event.target.checked)}
        />
        <span>
          Show me on event guestlists
          <span className="mt-1 block text-xs text-zinc-500">Your first name, last initial, and photo if you have one.</span>
        </span>
      </label>

      {error ? <p className="font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}

      <button
        type="submit"
        disabled={saving}
        className="h-11 w-full bg-white font-body text-sm font-semibold text-black disabled:opacity-50"
      >
        {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save'}
      </button>
    </form>
  )
}
