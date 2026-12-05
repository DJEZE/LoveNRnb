import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getCachedSpotifySong } from '@/lib/spotify-cache'
import { parseSpotifyTrackUrl } from '@/lib/spotify'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  if (!await verifySession(token)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = parseSpotifyTrackUrl(req.nextUrl.searchParams.get('url') ?? '')
  if (!parsed.ok || !parsed.url) {
    return NextResponse.json({ error: parsed.ok ? 'Paste a Spotify song link.' : parsed.error }, { status: 400 })
  }

  try {
    const row = await getCachedSpotifySong(parsed.url)
    return NextResponse.json({ title: row.title, artist: row.artist, artUrl: row.artUrl })
  } catch {
    return NextResponse.json({ title: null, artist: null, artUrl: null })
  }
}
