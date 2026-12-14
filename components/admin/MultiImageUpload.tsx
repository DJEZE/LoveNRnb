'use client'

import { useId, useState } from 'react'
import { put } from '@vercel/blob/client'
import { imageUrlsAfterUpload } from '@/lib/admin/event-form'

interface Props {
  images: string[]
  onChange: (images: string[]) => void
  onUploading?: (uploading: boolean) => void
  /** Heading above the drop area. Default 'Event Images'. */
  label?: string
}

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_BYTES = 10 * 1024 * 1024
const MAX_EDGE = 2000
const COMPRESS_OVER = 4.5 * 1024 * 1024

function extensionFor(type: string): string {
  if (type === 'image/png') return 'png'
  if (type === 'image/webp') return 'webp'
  if (type === 'image/gif') return 'gif'
  return 'jpg'
}

function readableUploadError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message.trim() : ''
  if (!message) return fallback
  if (/content[- ]type|mime/i.test(message)) return 'Only JPEG, PNG, WebP, or GIF images are accepted.'
  if (/too large|maximum size|exceeds/i.test(message)) return 'That photo is over 10 MB. Choose a smaller one.'
  return message
}

/** Shrink photos whose long edge is over ~2000px, or that are heavy enough to fail a normal request. GIFs stay as-is so animation is kept. */
async function shrinkLargePhoto(file: File): Promise<File> {
  if (file.type === 'image/gif' || !file.type.startsWith('image/')) return file
  try {
    const bitmap = await createImageBitmap(file)
    const longest = Math.max(bitmap.width, bitmap.height)
    const tooWide = longest > MAX_EDGE
    const tooHeavy = file.size > COMPRESS_OVER
    if (!tooWide && !tooHeavy) {
      bitmap.close()
      return file
    }
    const scale = tooWide ? MAX_EDGE / longest : 1
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close()
      return file
    }
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.85)
    })
    if (!blob) return file
    const base = file.name.replace(/\.[^.]+$/, '') || 'photo'
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' })
  } catch {
    return file
  }
}

export function MultiImageUpload({ images, onChange, onUploading, label = 'Event Images' }: Props) {
  const inputId = useId()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function setBusy(next: boolean) {
    setUploading(next)
    onUploading?.(next)
  }

  async function handleFiles(files: FileList) {
    setBusy(true)
    setError(null)
    const uploaded: string[] = []
    try {
      for (const file of Array.from(files)) {
        if (file.type && !ALLOWED_TYPES.includes(file.type)) {
          setError('Only JPEG, PNG, WebP, or GIF images are accepted.')
          break
        }
        const prepared = await shrinkLargePhoto(file)
        if (!ALLOWED_TYPES.includes(prepared.type)) {
          setError('Only JPEG, PNG, WebP, or GIF images are accepted.')
          break
        }
        if (prepared.size > MAX_BYTES) {
          setError(`${file.name} is over 10 MB. Choose a smaller photo.`)
          break
        }
        const pathname = `events/${crypto.randomUUID()}.${extensionFor(prepared.type)}`
        try {
          const tokenRes = await fetch('/api/admin/upload', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              type: 'blob.generate-client-token',
              payload: { pathname, clientPayload: null, multipart: false },
            }),
          })
          const tokenBody = await tokenRes.json().catch(() => ({})) as { clientToken?: string; error?: string }
          if (!tokenRes.ok || !tokenBody.clientToken) {
            setError(tokenBody.error ?? 'Upload failed. Try a smaller JPEG, PNG, WebP, or GIF.')
            break
          }
          const blob = await put(pathname, prepared, {
            access: 'public',
            token: tokenBody.clientToken,
            contentType: prepared.type,
          })
          uploaded.push(blob.url)
        } catch (err) {
          setError(readableUploadError(err, 'Upload failed. Try a smaller JPEG, PNG, WebP, or GIF.'))
          break
        }
      }
      if (uploaded.length > 0) onChange(imageUrlsAfterUpload(images, uploaded))
    } finally {
      setBusy(false)
    }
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
      <span className="block text-xs text-zinc-400 mb-2 uppercase tracking-wider">{label}</span>
      {error && (
        <p className="text-red-400 text-sm mb-2" role="alert">{error}</p>
      )}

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

      <label htmlFor={inputId} className={`block border-2 border-dashed rounded-xl transition-colors cursor-pointer ${uploading ? 'border-zinc-700 opacity-60' : 'border-zinc-700 hover:border-[#CC0000]'}`}>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="sr-only"
          disabled={uploading}
          autoComplete="off"
          onChange={(e) => {
            e.stopPropagation()
            const files = e.target.files
            e.target.value = ''
            if (files?.length) void handleFiles(files)
          }}
        />
        <div className="flex flex-col items-center justify-center gap-2 py-5 text-zinc-500">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" />
          </svg>
          <span className="text-xs">{uploading ? 'Uploading…' : images.length > 0 ? 'Add more images' : 'Upload images'}</span>
          <span className="text-[10px] text-zinc-600">JPEG, PNG, WebP, or GIF up to 10 MB. Large photos are resized first.</span>
        </div>
      </label>
    </div>
  )
}
