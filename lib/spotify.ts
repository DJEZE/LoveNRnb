export const SPOTIFY_TRACK_ERROR =
  'Paste a Spotify song link, like https://open.spotify.com/track/… or spotify:track:….'

export const SPOTIFY_LISTEN_LABEL = 'Listen on Spotify'

/** Public oEmbed is cached for a day. Failures are not cached. */
export const SPOTIFY_OEMBED_REVALIDATE_SECONDS = 60 * 60 * 24

const TRACK_ID = /^[0-9A-Za-z]{22}$/
const INTL_LOCALE = /^intl-[a-z]{2}(?:-[a-z]{2})?$/i
const META_NAME_ATTR = /\bname\s*=\s*(?:"([^"]*)"|'([^']*)')/i
const META_CONTENT_ATTR = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i
const NAME_MAX = 200

export type SpotifyTrackParse =
  | { ok: true; url: string | null; trackId: string | null }
  | { ok: false; error: string }

export type SpotifySongMeta = {
  title?: string | null
  artist?: string | null
  artUrl?: string | null
}

export type SpotifySongRowData = {
  title: string
  artist: string | null
  artUrl: string | null
  openUrl: string
  embedUrl: string
}

export function parseSpotifyTrackUrl(value: unknown): SpotifyTrackParse {
  if (value == null) return { ok: true, url: null, trackId: null }
  if (typeof value !== 'string') return { ok: false, error: SPOTIFY_TRACK_ERROR }
  const trimmed = value.trim()
  if (!trimmed) return { ok: true, url: null, trackId: null }

  const uri = /^spotify:track:([0-9A-Za-z]{22})$/i.exec(trimmed)
  if (uri) return canonical(uri[1])

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, error: SPOTIFY_TRACK_ERROR }
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: SPOTIFY_TRACK_ERROR }
  }
  if (url.username || url.password || url.hostname !== 'open.spotify.com') {
    return { ok: false, error: SPOTIFY_TRACK_ERROR }
  }

  const parts = url.pathname.split('/').filter(Boolean)
  let id: string | undefined
  if (parts.length === 2 && parts[0].toLowerCase() === 'track') {
    id = parts[1]
  } else if (
    parts.length === 3
    && INTL_LOCALE.test(parts[0])
    && parts[1].toLowerCase() === 'track'
  ) {
    id = parts[2]
  }
  if (!id || !TRACK_ID.test(id)) return { ok: false, error: SPOTIFY_TRACK_ERROR }
  return canonical(id)
}

export function canonicalSpotifyTrackUrl(value: unknown): string | null {
  const parsed = parseSpotifyTrackUrl(value)
  return parsed.ok ? parsed.url : null
}

function canonical(trackId: string): SpotifyTrackParse {
  return {
    ok: true,
    url: `https://open.spotify.com/track/${trackId}`,
    trackId,
  }
}

export function spotifySongRow(
  trackUrl: string | null | undefined,
  meta: SpotifySongMeta | null,
): SpotifySongRowData | null {
  const parsed = parseSpotifyTrackUrl(trackUrl ?? null)
  if (!parsed.ok || !parsed.url || !parsed.trackId) return null
  return {
    title: cleanName(meta?.title) ?? SPOTIFY_LISTEN_LABEL,
    artist: cleanName(meta?.artist),
    artUrl: httpsUrl(meta?.artUrl),
    openUrl: parsed.url,
    embedUrl: `https://open.spotify.com/embed/track/${parsed.trackId}?theme=0`,
  }
}

/**
 * Spotify's oEmbed `author_name` is the artist when present. The live payload
 * often omits it, and the public track page repeats the name in
 * `music:musician_description` (one tag per credited artist).
 */
export function artistFromTrackHtml(html: string): string | null {
  const names: string[] = []
  const tags = html.match(/<meta\b[^>]*>/gi) ?? []
  for (const tag of tags) {
    const metaName = attr(tag, 'name')
    if (metaName !== 'music:musician_description') continue
    const content = cleanName(attr(tag, 'content'))
    if (content && !names.includes(content)) names.push(content)
    if (names.length >= 8) break
  }
  return names.length > 0 ? names.join(', ') : null
}

export async function loadSpotifySong(
  trackUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SpotifySongRowData> {
  const parsed = parseSpotifyTrackUrl(trackUrl)
  if (!parsed.ok || !parsed.url) throw new Error(SPOTIFY_TRACK_ERROR)
  const oembed = await fetchOembed(parsed.url, fetchImpl)
  let artist = oembed.artist
  if (!artist) artist = await fetchTrackArtist(parsed.url, fetchImpl)
  const row = spotifySongRow(parsed.url, { title: oembed.title, artist, artUrl: oembed.artUrl })
  if (!row || row.title === SPOTIFY_LISTEN_LABEL) {
    throw new Error('Spotify oEmbed did not include a song title')
  }
  return row
}

export async function withSpotifyFallback(
  trackUrl: string | null | undefined,
  load: (canonicalUrl: string) => Promise<SpotifySongRowData>,
): Promise<SpotifySongRowData | null> {
  const parsed = parseSpotifyTrackUrl(trackUrl ?? null)
  if (!parsed.ok || !parsed.url) return null
  try {
    return await load(parsed.url)
  } catch {
    return spotifySongRow(parsed.url, null)
  }
}

async function fetchOembed(trackUrl: string, fetchImpl: typeof fetch): Promise<SpotifySongMeta> {
  const endpoint = `https://open.spotify.com/oembed?url=${encodeURIComponent(trackUrl)}`
  const res = await fetchImpl(endpoint, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
  })
  assertSpotifyHost(res)
  if (!res.ok) throw new Error(`Spotify oEmbed failed (${res.status})`)
  const text = await res.text()
  if (text.length > 100_000) throw new Error('Spotify oEmbed response was too large')
  let data: unknown
  try {
    data = JSON.parse(text) as unknown
  } catch {
    throw new Error('Spotify oEmbed was not JSON')
  }
  if (!data || typeof data !== 'object') throw new Error('Spotify oEmbed was empty')
  const record = data as Record<string, unknown>
  return {
    title: cleanName(record.title),
    artist: cleanName(record.author_name),
    artUrl: httpsUrl(record.thumbnail_url),
  }
}

async function fetchTrackArtist(trackUrl: string, fetchImpl: typeof fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(trackUrl, {
      headers: { accept: 'text/html', 'user-agent': 'LoveNRnb/event-page' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    assertSpotifyHost(res)
    if (!res.ok) return null
    const html = await res.text()
    if (html.length > 1_000_000) return null
    return artistFromTrackHtml(html)
  } catch {
    return null
  }
}

function assertSpotifyHost(res: Response) {
  if (!res.url) return
  let host = ''
  try {
    host = new URL(res.url).hostname
  } catch {
    throw new Error('Spotify response URL was invalid')
  }
  if (host !== 'open.spotify.com') throw new Error('Spotify response left open.spotify.com')
}

function attr(tag: string, name: 'name' | 'content'): string | null {
  const match = (name === 'name' ? META_NAME_ATTR : META_CONTENT_ATTR).exec(tag)
  const raw = match?.[1] ?? match?.[2]
  return raw == null ? null : decodeHtml(raw)
}

function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = decodeHtml(value).trim()
  if (!trimmed) return null
  return trimmed.slice(0, NAME_MAX)
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:') return null
    return url.toString()
  } catch {
    return null
  }
}

function decodeHtml(value: string): string {
  return value.replace(/&(?:#x[0-9a-fA-F]+|#\d+|amp|quot|apos|#39|lt|gt);/g, (entity) => {
    if (entity === '&amp;') return '&'
    if (entity === '&quot;') return '"'
    if (entity === '&apos;' || entity === '&#39;') return "'"
    if (entity === '&lt;') return '<'
    if (entity === '&gt;') return '>'
    const hex = /^&#x([0-9a-fA-F]+);$/.exec(entity)
    const dec = /^&#(\d+);$/.exec(entity)
    const code = hex ? parseInt(hex[1], 16) : dec ? parseInt(dec[1], 10) : NaN
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return entity
    try {
      return String.fromCodePoint(code)
    } catch {
      return entity
    }
  })
}
