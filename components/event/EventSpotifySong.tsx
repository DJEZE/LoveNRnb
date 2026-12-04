import { SpotifySongRow } from '@/components/event/SpotifySongRow'
import { getCachedSpotifySong } from '@/lib/spotify-cache'
import { withSpotifyFallback } from '@/lib/spotify'

export async function EventSpotifySong({ trackUrl }: { trackUrl: string | null | undefined }) {
  const row = await withSpotifyFallback(trackUrl, (url) => getCachedSpotifySong(url))
  if (!row) return null
  return <SpotifySongRow {...row} />
}
