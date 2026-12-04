'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

function ImageUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  async function handleFile(file: File) {
    setUploading(true)
    setUploadError(null)
    const fd = new FormData()
    fd.append('file', file)
    try {
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd })
      const body = await res.json().catch(() => ({})) as { url?: string; error?: string }
      if (res.ok && body.url) { onChange(body.url) }
      else { setUploadError(body.error ?? 'Upload failed') }
    } catch {
      setUploadError('Upload failed')
    }
    setUploading(false)
  }

  return (
    <div>
      <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Hero / Flyer Image</span>
      <label className={`block border-2 border-dashed transition-colors cursor-pointer ${uploading ? 'border-zinc-600 opacity-60' : 'border-zinc-700 hover:border-[#CC0000]'}`}>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          disabled={uploading}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f) }}
        />
        {value ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt="" className="w-full h-40 object-cover object-center" />
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
              <span className="text-white text-xs uppercase tracking-wider">Replace image</span>
            </div>
          </div>
        ) : (
          <div className="h-32 flex flex-col items-center justify-center gap-2 text-zinc-500">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-xs">{uploading ? 'Uploading…' : 'Click to upload flyer'}</span>
          </div>
        )}
      </label>
      {uploadError && <p className="text-red-400 text-xs mt-1">{uploadError}</p>}
      {value && (
        <button type="button" onClick={() => onChange('')} className="mt-1 text-xs text-zinc-500 hover:text-red-400 transition-colors">
          Remove image
        </button>
      )}
    </div>
  )
}

export default function NewEventPage() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: '',
    slug: '',
    description: '',
    agePolicy: '18+',
    startsAt: '',
    doorsAt: '',
    venueName: '',
    venueAddress: '',
    venueCity: '',
    venueState: '',
    venuePostalCode: '',
    venueTimezone: 'America/Chicago',
    heroImageUrl: '',
    dresscode: '',
    admissionCap: '',
  })

  function set(key: keyof typeof form, value: string) {
    setForm((f) => ({
      ...f,
      [key]: value,
      ...(key === 'name' && !f.slug
        ? { slug: value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }
        : {}),
    }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      // First create/find venue
      const venueRes = await fetch('/api/admin/venues', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: form.venueName,
          address: form.venueAddress,
          city: form.venueCity,
          state: form.venueState,
          postalCode: form.venuePostalCode,
          timezone: form.venueTimezone,
        }),
      })
      const venueBody = await venueRes.json().catch(() => ({})) as { id?: string; error?: string }
      if (!venueRes.ok) { setError(venueBody.error ?? 'Could not create venue'); setPending(false); return }

      const eventRes = await fetch('/api/admin/events', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          venueId: venueBody.id,
          name: form.name,
          slug: form.slug,
          description: form.description,
          agePolicy: form.agePolicy,
          startsAt: form.startsAt,
          doorsAt: form.doorsAt || form.startsAt,
          heroImageUrl: form.heroImageUrl || null,
          dresscode: form.dresscode || null,
          admissionCap: form.admissionCap ? Number(form.admissionCap) : null,
        }),
      })
      const eventBody = await eventRes.json().catch(() => ({})) as { id?: string; error?: string }
      if (!eventRes.ok) { setError(eventBody.error ?? 'Could not create event'); setPending(false); return }

      router.push(`/admin/events/${eventBody.id}`)
    } catch {
      setError('Request failed')
      setPending(false)
    }
  }

  const Field = ({ label, field, type = 'text', required }: { label: string; field: keyof typeof form; type?: string; required?: boolean }) => (
    <label className="block">
      <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">{label}{required && ' *'}</span>
      <input
        type={type}
        required={required}
        value={form[field]}
        onChange={(e) => set(field, e.target.value)}
        className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
      />
    </label>
  )

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-xl font-bold text-white mb-6">New event</h1>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Event name" field="name" required />
          <Field label="URL slug" field="slug" required />
        </div>
        <label className="block">
          <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Description</span>
          <textarea
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            rows={3}
            className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000] resize-none"
          />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Show starts" field="startsAt" type="datetime-local" required />
          <Field label="Doors open" field="doorsAt" type="datetime-local" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Age policy" field="agePolicy" required />
          <Field label="Dress code" field="dresscode" />
        </div>
        <Field label="Admission cap" field="admissionCap" type="number" />
        <ImageUpload value={form.heroImageUrl} onChange={(url) => set('heroImageUrl', url)} />

        <p className="text-xs text-zinc-500 uppercase tracking-wider pt-2">Venue</p>
        <Field label="Venue name" field="venueName" required />
        <Field label="Address" field="venueAddress" required />
        <div className="grid grid-cols-3 gap-4">
          <Field label="City" field="venueCity" required />
          <Field label="State" field="venueState" required />
          <Field label="ZIP" field="venuePostalCode" required />
        </div>
        <label className="block">
          <span className="block text-xs text-zinc-400 mb-1 uppercase tracking-wider">Timezone</span>
          <select
            value={form.venueTimezone}
            onChange={(e) => set('venueTimezone', e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-700 text-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#CC0000]"
          >
            <option value="America/New_York">Eastern</option>
            <option value="America/Chicago">Central</option>
            <option value="America/Denver">Mountain</option>
            <option value="America/Los_Angeles">Pacific</option>
          </select>
        </label>

        {error && <p className="text-red-400 text-sm">{error}</p>}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={pending}
            className="bg-[#CC0000] text-white px-6 py-2.5 text-sm uppercase tracking-wider disabled:opacity-40"
          >
            {pending ? 'Creating…' : 'Create event'}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="text-zinc-400 text-sm hover:text-white px-4"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
