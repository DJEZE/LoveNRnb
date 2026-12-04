'use client'

import { useState } from 'react'

interface Props {
  images: string[]       // array of URLs, first = cover
  onChange: (images: string[]) => void
}

export function MultiImageUpload({ images, onChange }: Props) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFiles(files: FileList) {
    setUploading(true)
    setError(null)
    const uploaded: string[] = []
    for (const file of Array.from(files)) {
      const fd = new FormData()
      fd.append('file', file)
      try {
        const res = await fetch('/api/admin/upload', { method: 'POST', body: fd })
        const body = await res.json().catch(() => ({})) as { url?: string; error?: string }
        if (res.ok && body.url) {
          uploaded.push(body.url)
        } else {
          setError(body.error ?? 'Upload failed')
          break
        }
      } catch {
        setError('Upload failed')
        break
      }
    }
    if (uploaded.length > 0) onChange([...images, ...uploaded])
    setUploading(false)
  }

  function removeImage(idx: number) {
    onChange(images.filter((_, i) => i !== idx))
  }

  function moveFirst(idx: number) {
    if (idx === 0) return
    const next = [...images]
    const [item] = next.splice(idx, 1)
    next.unshift(item)
    onChange(next)
  }

  return (
    <div>
      <span className="block text-xs text-zinc-400 mb-2 uppercase tracking-wider">Event Images</span>

      {/* Image grid */}
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2 mb-3">
          {images.map((url, idx) => (
            <div key={url} className="relative aspect-[3/4] rounded-xl overflow-hidden bg-zinc-900 group">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="w-full h-full object-cover" />
              {idx === 0 && (
                <div className="absolute top-1.5 left-1.5 bg-black/70 text-white text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                  Cover
                </div>
              )}
              {/* Actions overlay */}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                {idx !== 0 && (
                  <button
                    type="button"
                    onClick={() => moveFirst(idx)}
                    className="bg-white text-black text-[10px] font-semibold px-2 py-1 rounded-full"
                  >
                    Set cover
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  className="bg-red-600 text-white text-[10px] font-semibold px-2 py-1 rounded-full"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload button */}
      <label className={`block border-2 border-dashed rounded-xl transition-colors cursor-pointer ${uploading ? 'border-zinc-700 opacity-60' : 'border-zinc-700 hover:border-[#CC0000]'}`}>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="sr-only"
          disabled={uploading}
          onChange={(e) => { if (e.target.files?.length) handleFiles(e.target.files) }}
        />
        <div className="flex flex-col items-center justify-center gap-2 py-5 text-zinc-500">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" />
          </svg>
          <span className="text-xs">{uploading ? 'Uploading…' : images.length > 0 ? 'Add more images' : 'Upload images'}</span>
          <span className="text-[10px] text-zinc-600">JPEG, PNG, WebP up to 10 MB each · tap cover to reorder</span>
        </div>
      </label>

      {error && (
        <p className="text-red-400 text-xs mt-2">{error}</p>
      )}
    </div>
  )
}
