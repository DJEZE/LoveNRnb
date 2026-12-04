export type PlaceSuggestion = {
  placeId: string
  label: string
}

export type PlaceAddress = {
  name: string
  address: string
  city: string
  state: string
  postalCode: string
}

export type PlacesClient = {
  autocomplete(input: { query: string; sessionToken: string }): Promise<PlaceSuggestion[]>
  details(input: { placeId: string; sessionToken: string }): Promise<PlaceAddress | null>
}

export type AddressComponent = {
  longText?: string
  shortText?: string
  types?: string[]
}

export function addressFromComponents(
  components: AddressComponent[],
  displayName = '',
): PlaceAddress {
  const text = (type: string, short = false) => {
    const found = components.find((component) => component.types?.includes(type))
    const value = short ? found?.shortText : found?.longText
    return (value || found?.longText || '').trim()
  }
  const street = [text('street_number'), text('route')].filter(Boolean).join(' ')
  const city = text('locality') || text('postal_town') || text('sublocality') || text('administrative_area_level_2')
  return {
    name: displayName.trim(),
    address: street,
    city,
    state: text('administrative_area_level_1', true),
    postalCode: text('postal_code'),
  }
}
