import { NextRequest, NextResponse } from 'next/server'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'

export const runtime = 'nodejs'

/** Hero and brand videos, and the partnership deck. Admins only. Photos keep using /api/admin/upload. */
const KINDS: Record<string, { types: string[]; max: number }> = {
  mp4: { types: ['video/mp4'], max: 200 * 1024 * 1024 },
  webm: { types: ['video/webm'], max: 200 * 1024 * 1024 },
  pdf: { types: ['application/pdf'], max: 50 * 1024 * 1024 },
}

export async function POST(req: NextRequest) {
  if (!(await verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? ''))) return NextResponse.json({ error: 'Sign in again to upload.' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as HandleUploadBody | null
  if (body?.type !== 'blob.generate-client-token') return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: 'File storage is not connected in Vercel.' }, { status: 503 })
  try {
    return NextResponse.json(await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async (pathname) => {
        const kind = KINDS[/^fifty\/[\w-]+\.(mp4|webm|pdf)$/.exec(pathname)?.[1] ?? '']
        if (!kind) throw new Error('Only MP4, WebM or PDF files are accepted')
        return { allowedContentTypes: kind.types, maximumSizeInBytes: kind.max, addRandomSuffix: true }
      },
    }))
  } catch (error) {
    const m = error instanceof Error ? error.message : ''
    return NextResponse.json({ error: /^Only MP4/.test(m) ? m : 'Upload failed' }, { status: 400 })
  }
}
