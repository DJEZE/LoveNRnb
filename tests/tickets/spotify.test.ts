import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SPOTIFY_LISTEN_LABEL,
  SPOTIFY_OEMBED_REVALIDATE_SECONDS,
  SPOTIFY_TRACK_ERROR,
  artistFromTrackHtml,
  loadSpotifySong,
  parseSpotifyTrackUrl,
  spotifySongRow,
  withSpotifyFallback,
} from '../../lib/spotify'

const ID = '4cOdK2wGLETKBW3PvgPWqT'
const CANONICAL = `https://open.spotify.com/track/${ID}`
const EMBED = `https://open.spotify.com/embed/track/${ID}?theme=0`
const OEMBED = `https://open.spotify.com/oembed?url=${encodeURIComponent(CANONICAL)}`

test('spotify song links normalize to the canonical track url', () => {
  const accepted = [
    CANONICAL,
    `https://open.spotify.com/track/${ID}?si=abc123`,
    `https://open.spotify.com/track/${ID}?si=abc123&utm_source=copy-link#start`,
    `https://open.spotify.com/track/${ID}/`,
    `http://open.spotify.com/track/${ID}`,
    `https://open.spotify.com/intl-de/track/${ID}`,
    `https://open.spotify.com/intl-de/track/${ID}?si=xyz`,
    `https://open.spotify.com/intl-en-us/track/${ID}`,
    `HTTPS://OPEN.SPOTIFY.COM/INTL-DE/track/${ID}`,
    `spotify:track:${ID}`,
    `  Spotify:Track:${ID}  `,
  ]
  for (const input of accepted) {
    const parsed = parseSpotifyTrackUrl(input)
    assert.equal(parsed.ok, true, input)
    if (parsed.ok) {
      assert.equal(parsed.url, CANONICAL, input)
      assert.equal(parsed.trackId, ID, input)
    }
  }
  for (const input of ['', '   ', null]) {
    const parsed = parseSpotifyTrackUrl(input)
    assert.equal(parsed.ok, true)
    if (parsed.ok) assert.equal(parsed.url, null)
  }
})

test('other links are rejected with a spotify song message', () => {
  const rejected = [
    `https://open.spotify.com/playlist/${ID}`,
    `https://open.spotify.com/album/${ID}`,
    `https://open.spotify.com/artist/${ID}`,
    `https://open.spotify.com/episode/${ID}`,
    `https://open.spotify.com/embed/track/${ID}`,
    `https://open.spotify.com/intl-germany/track/${ID}`,
    `https://open.spotify.com/track/short`,
    `https://play.spotify.com/track/${ID}`,
    `https://spotify.link/AbCdEfGhIj`,
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    `spotify:album:${ID}`,
    `spotify:track:${ID}?si=abc`,
    'not a link',
    42,
  ]
  for (const input of rejected) {
    const parsed = parseSpotifyTrackUrl(input)
    assert.equal(parsed.ok, false, String(input))
    if (!parsed.ok) assert.equal(parsed.error, SPOTIFY_TRACK_ERROR)
  }
})

test('oEmbed maps title, artist, and art, and a failure still yields a listen row', async () => {
  assert.equal(SPOTIFY_OEMBED_REVALIDATE_SECONDS, 86_400)

  let calls: string[] = []
  const success = mockFetch((url) => {
    calls.push(url)
    if (url === OEMBED) {
      return Response.json({
        title: 'Never Gonna Give You Up',
        author_name: 'Rick Astley',
        thumbnail_url: 'https://i.scdn.co/image/art',
      })
    }
    throw new Error(`unexpected ${url}`)
  })
  const row = await loadSpotifySong(CANONICAL, success)
  assert.deepEqual(calls, [OEMBED])
  assert.equal(row.title, 'Never Gonna Give You Up')
  assert.equal(row.artist, 'Rick Astley')
  assert.equal(row.artUrl, 'https://i.scdn.co/image/art')
  assert.equal(row.openUrl, CANONICAL)
  assert.equal(row.embedUrl, EMBED)

  calls = []
  const fromPage = mockFetch((url) => {
    calls.push(url)
    if (url === OEMBED) {
      return Response.json({
        title: 'Never Gonna Give You Up',
        thumbnail_url: 'http://insecure.example/art.png',
      })
    }
    if (url === CANONICAL) {
      return new Response(
        '<meta name="music:musician_description" content="Rick Astley">'
        + '<meta content="Jack Harlow" name="music:musician_description">'
        + '<meta name="music:musician_description" content="Simon &amp; Garfunkel">',
        { status: 200, headers: { 'content-type': 'text/html' } },
      )
    }
    throw new Error(`unexpected ${url}`)
  })
  const credited = await loadSpotifySong(`spotify:track:${ID}`, fromPage)
  assert.deepEqual(calls, [OEMBED, CANONICAL])
  assert.equal(credited.title, 'Never Gonna Give You Up')
  assert.equal(credited.artist, 'Rick Astley, Jack Harlow, Simon & Garfunkel')
  assert.equal(credited.artUrl, null)
  assert.equal(credited.embedUrl, EMBED)

  const down = await withSpotifyFallback(CANONICAL, async () => {
    throw new Error('spotify down')
  })
  assert.equal(down?.title, SPOTIFY_LISTEN_LABEL)
  assert.equal(down?.artist, null)
  assert.equal(down?.artUrl, null)
  assert.equal(down?.openUrl, CANONICAL)
  assert.equal(down?.embedUrl, EMBED)

  const httpDown = mockFetch(() => new Response('nope', { status: 502 }))
  await assert.rejects(() => loadSpotifySong(CANONICAL, httpDown))
  const fallback = await withSpotifyFallback(CANONICAL, () => loadSpotifySong(CANONICAL, httpDown))
  assert.equal(fallback?.title, 'Listen on Spotify')
  assert.equal(spotifySongRow(`https://open.spotify.com/playlist/${ID}`, null), null)
  assert.equal(await withSpotifyFallback(`https://open.spotify.com/album/${ID}`, async () => {
    throw new Error('should not load')
  }), null)
})

test('artist names are read from the public track page meta', () => {
  assert.equal(artistFromTrackHtml('<meta name="description" content="nope">'), null)
  assert.equal(
    artistFromTrackHtml('<meta name="music:musician_description" content="Beyonc&#233;">'),
    'Beyoncé',
  )
})

function mockFetch(handle: (url: string) => Response): typeof fetch {
  return (async (input: RequestInfo | URL) => handle(String(input))) as typeof fetch
}
