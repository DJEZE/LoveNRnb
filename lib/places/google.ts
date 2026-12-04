import { addressFromComponents, type AddressComponent, type PlacesClient } from './types'

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

const AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete'

export function googlePlaces(apiKey: string, fetchImpl: FetchLike = fetch): PlacesClient {
  const headers = {
    'content-type': 'application/json',
    'X-Goog-Api-Key': apiKey,
  }
  return {
    async autocomplete({ query, sessionToken }) {
      const response = await fetchImpl(AUTOCOMPLETE_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          input: query,
          sessionToken,
          includedRegionCodes: ['us'],
          languageCode: 'en',
        }),
      })
      if (!response.ok) return []
      const body = await response.json() as {
        suggestions?: { placePrediction?: { placeId?: string; text?: { text?: string } } }[]
      }
      return (body.suggestions ?? []).flatMap((suggestion) => {
        const placeId = suggestion.placePrediction?.placeId
        const label = suggestion.placePrediction?.text?.text
        return placeId && label ? [{ placeId, label }] : []
      }).slice(0, 5)
    },
    async details({ placeId, sessionToken }) {
      const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?sessionToken=${encodeURIComponent(sessionToken)}`
      const response = await fetchImpl(url, {
        headers: {
          ...headers,
          'X-Goog-FieldMask': 'displayName,addressComponents',
        },
      })
      if (!response.ok) return null
      const body = await response.json() as {
        displayName?: { text?: string }
        addressComponents?: AddressComponent[]
      }
      const place = addressFromComponents(body.addressComponents ?? [], body.displayName?.text ?? '')
      if (!place.address && !place.city && !place.postalCode) return null
      return place
    },
  }
}
