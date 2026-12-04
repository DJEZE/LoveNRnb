const VENUE_FIELDS = ['name', 'address', 'city', 'state', 'postalCode', 'timezone'] as const

export type VenueField = (typeof VENUE_FIELDS)[number]

export function missingVenueFields(body: Partial<Record<VenueField, unknown>> | null | undefined): VenueField[] {
  if (!body) return [...VENUE_FIELDS]
  return VENUE_FIELDS.filter((key) => {
    const value = body[key]
    return typeof value !== 'string' || value.trim().length === 0
  })
}
