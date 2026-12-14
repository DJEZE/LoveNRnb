import Constants from 'expo-constants'

export const SITE_URL: string =
  (Constants.expoConfig?.extra?.siteUrl as string | undefined) ?? 'https://lovenrnb.com'

export type Venue = { name: string; address: string; city: string; state: string; timezone: string }
export type AppEvent = {
  slug: string
  name: string
  description: string
  startsAt: string
  doorsAt: string
  agePolicy: string
  imageUrl: string | null
  brand: 'lovenrnb' | 'offthewall' | 'collab'
  venue: Venue
  url: string
}
export type OwnedTicket = {
  id: string
  orderPublicNumber: string
  eventName: string
  eventDate: string | null
  ticketTypeName: string
  admits: number
  checkedIn: boolean
  signedToken: string | null
  applePassUrl: string | null
  pendingTransfer: boolean
}
export type SavedEvent = { slug: string; name: string; startsAt: string }
export type Customer = {
  name: string
  email: string
  phone: string | null
  marketingEmail: boolean
  marketingSms: boolean
  imageUrl: string | null
}

export type TokenGetter = () => Promise<string | null>

async function request<T>(path: string, getToken?: TokenGetter, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (getToken) {
    const token = await getToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch(`${SITE_URL}${path}`, { ...init, headers: { ...headers, ...(init?.headers as object) } })
  if (!res.ok) throw new Error(`${res.status}`)
  return (await res.json()) as T
}

export const api = {
  events: () => request<{ events: AppEvent[] }>('/api/mobile/events').then((r) => r.events),
  tickets: (t: TokenGetter) => request<{ tickets: OwnedTicket[] }>('/api/customer/tickets', t).then((r) => r.tickets),
  saved: (t: TokenGetter) => request<{ events: SavedEvent[] }>('/api/customer/saved-events', t).then((r) => r.events),
  setSaved: (t: TokenGetter, slug: string, keep: boolean) =>
    request<{ ok: boolean }>('/api/customer/saved-events', t, { method: keep ? 'POST' : 'DELETE', body: JSON.stringify({ slug }) }),
  me: (t: TokenGetter) => request<{ customer: Customer | null }>('/api/auth/customer/me', t).then((r) => r.customer),
  patchMe: (t: TokenGetter, body: Partial<Pick<Customer, 'marketingEmail' | 'marketingSms'>>) =>
    request<{ ok: boolean }>('/api/auth/customer/me', t, { method: 'PATCH', body: JSON.stringify(body) }),
}

export function cityLabel(v: Venue): string {
  return `${v.city}, ${v.state}`
}

export function formatDate(iso: string, tz?: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: tz })
}
export function formatTime(iso: string, tz?: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz })
}
