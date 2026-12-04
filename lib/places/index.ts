import { googlePlaces } from './google'
import type { PlaceAddress, PlaceSuggestion, PlacesClient } from './types'

export type { PlaceAddress, PlaceSuggestion, PlacesClient } from './types'
export { addressFromComponents } from './types'

export function placesClientFromEnv(fetchImpl?: typeof fetch): PlacesClient | null {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim()
  if (!key) return null
  return googlePlaces(key, fetchImpl)
}

export async function suggestPlaces(
  query: string,
  sessionToken: string,
  client: PlacesClient | null,
): Promise<{ enabled: boolean; suggestions: PlaceSuggestion[] }> {
  const trimmed = query.trim()
  if (!client) return { enabled: false, suggestions: [] }
  if (trimmed.length < 3 || !sessionToken) return { enabled: true, suggestions: [] }
  const suggestions = await client.autocomplete({ query: trimmed.slice(0, 200), sessionToken })
  return { enabled: true, suggestions }
}

export async function placeDetails(
  placeId: string,
  sessionToken: string,
  client: PlacesClient | null,
): Promise<{ enabled: boolean; place: PlaceAddress | null }> {
  if (!client) return { enabled: false, place: null }
  if (!placeId.trim() || !sessionToken) return { enabled: true, place: null }
  const place = await client.details({ placeId: placeId.trim().slice(0, 300), sessionToken })
  return { enabled: true, place }
}
