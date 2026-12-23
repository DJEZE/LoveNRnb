/** "Hosted by …" text. Pure, shared by web, email, Apple Wallet and the app APIs. */

export type PublicHost = { id: string; slug: string; name: string; logoUrl: string | null; websiteUrl: string | null }
export type EventHosts = { primary: PublicHost | null; cohosts: PublicHost[] }

export const NO_HOSTS: EventHosts = { primary: null, cohosts: [] }
export const TICKETING_PLATFORM = 'LoveNRnB'
export const POWERED_BY = 'Powered by LoveNRnB'

/** Primary first, then co-hosts: "DJEZE & Friends", "A x B", "A x B x C". Null when no host is set. */
export function hostNames(h: EventHosts | null | undefined): string | null {
  if (!h?.primary) return null
  const co = h.cohosts.map((c) => c.name).filter((n) => n !== h.primary!.name)
  return [h.primary.name, ...co].join(' x ')
}

export function hostedByLabel(h: EventHosts | null | undefined): string | null {
  const names = hostNames(h)
  return names ? `Hosted by ${names}` : null
}

const BRAND_FALLBACK: Record<string, PublicHost> = {
  lovenrnb: { id: 'host_lovenrnb', slug: 'lovenrnb', name: 'LoveNRnB', logoUrl: null, websiteUrl: null },
  offthewall: { id: 'host_off_the_wall', slug: 'off-the-wall', name: 'Off The Wall', logoUrl: null, websiteUrl: null },
}

/**
 * The hosts to show. The host links are the source of truth. Until the host SQL has run (or for an event an
 * admin hasn't assigned yet), an event whose brand setting is explicitly LoveNRnB or Off The Wall shows that
 * brand, exactly as the backfill would. Collab events get no guess: no host is shown.
 */
export function displayHosts(hosts: EventHosts | null | undefined, brand: string | null | undefined): EventHosts {
  if (hosts?.primary) return hosts
  const fallback = brand ? BRAND_FALLBACK[brand] : undefined
  return fallback ? { primary: fallback, cohosts: hosts?.cohosts ?? [] } : { primary: null, cohosts: hosts?.cohosts ?? [] }
}

export const HOST_CONTACT_EMAIL = 'tickets@lovenrnb.com'

/**
 * The older brand setting (lovenrnb / offthewall / collab) still decides which pages list an event
 * (the Off The Wall events page, the app's sections). It is worked out from the hosts so it can't disagree:
 * Off The Wall with LoveNRnB = collab, Off The Wall (with anyone else) = offthewall, everything else = lovenrnb
 * (every brand sells on lovenrnb.com).
 */
export function legacyBrandForHosts(hostSlugs: string[]): 'lovenrnb' | 'offthewall' | 'collab' {
  const otw = hostSlugs.includes('off-the-wall')
  const love = hostSlugs.includes('lovenrnb')
  if (otw && love) return 'collab'
  if (otw) return 'offthewall'
  return 'lovenrnb'
}
