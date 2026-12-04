import { unstable_cache } from 'next/cache'
import { loadSpotifySong, SPOTIFY_OEMBED_REVALIDATE_SECONDS } from '@/lib/spotify'

// The event page is force-dynamic, which turns ordinary fetches into no-store.
// Cache the resolved song here so Spotify is not called on every request.
// loadSpotifySong throws when oEmbed fails, and unstable_cache does not store that.
export const getCachedSpotifySong = unstable_cache(
  async (trackUrl: string) => loadSpotifySong(trackUrl),
  ['event-spotify-oembed'],
  { revalidate: SPOTIFY_OEMBED_REVALIDATE_SECONDS },
)
