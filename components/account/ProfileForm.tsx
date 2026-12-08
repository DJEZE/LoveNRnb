'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { User } from 'lucide-react'
import { MarketingPreferenceFields } from '@/components/account/MarketingPreferenceFields'

type Profile = { birthday: string; instagram: string; tiktok: string }
type Marketing = { email: boolean; sms: boolean }

const PHOTO_MAX_BYTES = 5 * 1024 * 1024

const inputClass = 'h-11 w-full border border-zinc-700 bg-zinc-900 px-3 font-body text-sm text-white placeholder:text-zinc-600 focus:border-zinc-400 focus:outline-none'

export function ProfileForm() {
  const [profile, setProfile] = useState<Profile>({ birthday: '', instagram: '', tiktok: '' })
  const [marketing, setMarketing] = useState<Marketing | null>(null)
  const [showOnGuestlist, setShowOnGuestlist] = useState(true)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    fetch('/api/auth/customer/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((d: { customer: { birthday?: string | null; instagram?: string | null; tiktok?: string | null; marketingEmail?: boolean; marketingSms?: boolean; marketingKnown?: boolean; showOnGuestlist?: boolean; imageUrl?: string | null } | null }) => {
        if (!d.customer) return
        setProfile({
          birthday: d.customer.birthday ?? '',
          instagram: d.customer.instagram ?? '',
          tiktok: d.customer.tiktok ?? '',
        })
        setImageUrl(typeof d.customer.imageUrl === 'string' && d.customer.imageUrl ? d.customer.imageUrl : null)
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
      <ProfilePhoto imageUrl={imageUrl} onChange={setImageUrl} />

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

function ProfilePhoto({ imageUrl, onChange }: { imageUrl: string | null; onChange: (url: string | null) => void }) {
  const inputId = useId()
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || busy) return
    if (file.size > PHOTO_MAX_BYTES) {
      setError('That photo is over 5 MB. Choose a smaller one.')
      return
    }
    setBusy('upload')
    setError(null)
    try {
      const body = new FormData()
      body.set('file', file)
      const res = await fetch('/api/customer/photo', { method: 'POST', body, credentials: 'include' })
      const data = await res.json().catch(() => ({})) as { imageUrl?: string | null; error?: string }
      if (!res.ok || typeof data.imageUrl !== 'string' || !data.imageUrl) {
        setError(data.error ?? 'Could not upload that photo.')
        return
      }
      onChange(data.imageUrl)
    } catch {
      setError('Could not upload that photo.')
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    if (busy) return
    setBusy('remove')
    setError(null)
    try {
      const res = await fetch('/api/customer/photo', { method: 'DELETE', credentials: 'include' })
      const data = await res.json().catch(() => ({})) as { imageUrl?: string | null; error?: string }
      if (!res.ok) {
        setError(data.error ?? 'Could not remove that photo.')
        return
      }
      onChange(null)
    } catch {
      setError('Could not remove that photo.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <span className="inline-flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-zinc-700 bg-zinc-800 text-zinc-500">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="Profile photo" className="h-full w-full object-cover" />
        ) : (
          <User size={32} strokeWidth={1.5} aria-hidden />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-body text-xs text-zinc-400">Profile photo</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label
            htmlFor={inputId}
            className={`inline-flex h-11 cursor-pointer items-center justify-center border border-zinc-700 bg-zinc-900 px-4 font-body text-sm text-white ${busy ? 'pointer-events-none opacity-50' : ''}`}
          >
            {busy === 'upload' ? 'Uploading…' : imageUrl ? 'Change photo' : 'Add photo'}
          </label>
          {imageUrl ? (
            <button
              type="button"
              onClick={remove}
              disabled={busy !== null}
              className="inline-flex h-11 items-center justify-center border border-zinc-700 px-4 font-body text-sm text-zinc-300 disabled:opacity-50"
            >
              {busy === 'remove' ? 'Removing…' : 'Remove'}
            </button>
          ) : null}
        </div>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
          className="sr-only"
          onChange={onPick}
          disabled={busy !== null}
        />
        {error ? <p className="mt-2 font-body text-sm text-[#CC0000]" role="alert">{error}</p> : null}
      </div>
    </div>
  )
}
