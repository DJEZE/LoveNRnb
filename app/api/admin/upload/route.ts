import { NextRequest, NextResponse } from 'next/server'
import { del } from '@vercel/blob'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { storedRasterIsAllowed } from '@/lib/uploads/raster'

export const runtime = 'nodejs'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_BYTES = 10 * 1024 * 1024
const PATHNAME = /^events\/[a-zA-Z0-9._-]+\.(jpe?g|png|webp|gif)$/

const STORAGE_ERROR = 'Image storage is not configured. Connect a Vercel Blob store to this project.'

function uploadError(error: unknown): { message: string; status: number } {
  const message = error instanceof Error ? error.message : 'Upload failed'
  if (message === 'Unauthorized') return { message: 'Sign in again to upload images.', status: 401 }
  if (message === 'Only JPEG, PNG, WebP, or GIF images are accepted') return { message, status: 400 }
  if (message.includes('BLOB_READ_WRITE_TOKEN') || message.includes('No read-write token') || message.includes('No blob credentials')) {
    return { message: STORAGE_ERROR, status: 503 }
  }
  if (/token|secret|key|password|postgres|BLOB_/i.test(message) || message.length > 180) {
    return { message: 'Upload failed', status: 400 }
  }
  return { message, status: 400 }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as HandleUploadBody | null
  if (!body || (body.type !== 'blob.generate-client-token' && body.type !== 'blob.upload-completed')) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  }

  if (body.type === 'blob.generate-client-token') {
    const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
    if (!await verifySession(token)) {
      return NextResponse.json({ error: 'Sign in again to upload images.' }, { status: 401 })
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json({ error: STORAGE_ERROR }, { status: 503 })
    }
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
        if (!await verifySession(token)) throw new Error('Unauthorized')
        if (!PATHNAME.test(pathname)) {
          throw new Error('Only JPEG, PNG, WebP, or GIF images are accepted')
        }
        return {
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: true,
        }
      },
      onUploadCompleted: async ({ blob }) => {
        let allowed = false
        try {
          allowed = await storedRasterIsAllowed(blob.url, MAX_BYTES)
        } catch {
          allowed = false
        }
        if (!allowed) {
          await del(blob.url).catch(() => {})
          throw new Error('Only JPEG, PNG, WebP, or GIF images are accepted')
        }
      },
    })
    return NextResponse.json(jsonResponse)
  } catch (error) {
    const { message, status } = uploadError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
