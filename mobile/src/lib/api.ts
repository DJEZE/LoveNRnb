import Constants from 'expo-constants'

/**
 * lovenrnb.com answers with a 307 redirect to www.lovenrnb.com, and iOS drops the Authorization header
 * on a cross-host redirect (so signed-in requests arrive without a token). Always call the www host.
 */
export function normalizeSiteUrl(value: string | undefined | null): string {
  const raw = (value ?? '').trim().replace(/\/+$/, '')
  if (!raw) return 'https://www.lovenrnb.com'
  try {
    const url = new URL(raw.includes('://') ? raw : `https://${raw}`)
    if (url.hostname.toLowerCase() === 'lovenrnb.com') url.hostname = 'www.lovenrnb.com'
    return url.origin
  } catch {
    return 'https://www.lovenrnb.com'
  }
}

export const SITE_URL: string = normalizeSiteUrl(
  (Constants.expoConfig?.extra?.siteUrl as string | undefined) ?? process.env.EXPO_PUBLIC_SITE_URL,
)

/** Warn if a request was redirected to another host (that is how the auth header gets lost). */
function warnOnRedirect(requested: string, res: Response) {
  try {
    if ((res.status >= 300 && res.status < 400) || (res.url && new URL(res.url).host !== new URL(requested).host)) {
      console.warn(`[api] redirected: ${requested} -> ${res.url || res.status}`)
    }
  } catch {}
}

export type BrandKey = 'live' | 'fest' | 'offthewall' | 'closequarterz' | 'baldkittyfridays' | 'fiftyfridays'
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
  brandKey: BrandKey
  venue: Venue
  url: string
  /** "Hosted by …" and the primary host. Older servers leave these out. */
  hostedBy?: string | null
  host?: { slug: string; name: string } | null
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
  /** "Hosted by …" and "Venue — City, ST". Older servers leave these out. */
  hostedBy?: string | null
  venueLabel?: string | null
  /** Tickets of this type in the same order, and this ticket's number among them. */
  quantity?: number
  position?: number
}
export type SavedEvent = { slug: string; name: string; startsAt: string }
export type Customer = {
  name: string
  email: string
  phone: string | null
  birthday: string | null
  instagram: string | null
  tiktok: string | null
  marketingEmail: boolean
  marketingSms: boolean
  marketingKnown: boolean
  hasSavedCustomer: boolean
  showOnGuestlist: boolean
  imageUrl: string | null
}
export type CustomerPatch = Partial<Pick<Customer, 'marketingEmail' | 'marketingSms' | 'birthday' | 'instagram' | 'tiktok' | 'showOnGuestlist'>>

export type SheetTier = {
  id: string
  name: string
  description: string | null
  currency: string
  priceCents: number
  allInLabel: string
  feeLabel: string
  size: number
  canAdd: boolean
  minPurchases: number
  maxPurchases: number
  saleLabel: string | null
  reason: string | null
  onSale: boolean
}
export type SheetSection = { id: string; label: string; count: number; fromLabel: string | null; tiers: SheetTier[] }
export type EventDetails = {
  tagline: string
  description: string
  about: string | null
  agePolicy: string
  doorsAt: string
  doorsLabel: string | null
  schedule: { date: string; time: string }
  address: string | null
  images: string[]
  lineup: { id: string; name: string; role: string; photoUrl: string | null }[]
  salesMode: string
  endsAt: string | null
  timeZone: string
  host: { name: string; email: string; verified: boolean }
  spotify: { title: string; artist: string | null; artUrl: string | null; openUrl: string } | null
  buy: { label: string; enabled: boolean }
}
export type EventTiers = { eventId: string; slug: string; name: string; startsAt: string; venue: Venue; details: EventDetails; sections: SheetSection[] }
export type BrandBlock = {
  id: string
  kicker?: string
  title?: string
  paragraphs?: string[]
  items?: { label: string; value?: string; sub?: string; badge?: string }[]
  chips?: string[]
  metrics?: { value: string; label: string }[]
  images?: string[]
  gallery?: { src: string; caption?: string }[]
}
export type BrandPage = {
  brand: { key: BrandKey; name: string; tagline: string; headline: string; intro: string; heroImage: string | null; blocks: BrandBlock[] }
  events: AppEvent[]
  markets: { city: string; state: string; dateLabel: string; description: string; slug: string | null }[]
  videos: CqSession[]
  moreVideos: CqSession[]
}
export type CqSession = {
  id: string
  youtubeId: string
  title: string
  thumbnailUrl: string | null
  artistName: string | null
  genre: string | null
  category: 'artist_session' | 'dj_session' | null
  viewCount: number | null
}
export type Promo = {
  promoCodeId: string
  code: string
  discountCents: number
  feeCents: number
  totalCents: number
  discountType: string
  discountValue: number
}
export type Quote = { subtotalCents: number; ticketCount: number; feeCents: number; totalCents: number; currency: string }
export type Buyer = { firstName: string; lastName: string; email: string; phone: string; gender: 'FEMALE' | 'MALE' | 'PREFER_NOT_TO_SAY' }
export type CartItem = { ticketTypeId: string; quantity: number }
export type PaymentStart = { clientSecret: string; paymentIntentId: string; amountCents: number; currency: string }
export type OrderSummary = {
  id: string
  publicNumber?: string
  status: string
  totalCents?: number
  createdAt?: string
  event: { name: string; startsAt: string; venue: { name: string; city: string; state: string } }
  items: { quantity: number; ticketType: { name: string } }[]
}

export type TokenGetter = (options?: { skipCache?: boolean }) => Promise<string | null>

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, getToken?: TokenGetter, init?: RequestInit, skipCache = false): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (getToken) {
    const token = await getToken(skipCache ? { skipCache: true } : undefined)
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const url = `${SITE_URL}${path}`
  const res = await fetch(url, { ...init, headers: { ...headers, ...(init?.headers as object) } })
  warnOnRedirect(url, res)
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(res.status, body?.error ?? `Request failed (${res.status})`)
  }
  return (await res.json()) as T
}

export type Guestlist = {
  enabled: boolean
  count: number
  displayCount: string
  people: { name: string; imageUrl: string | null }[]
  more: number
}

export type StaffRole = 'admin' | 'door_staff' | 'fan'
export type DoorEvent = { id: string; slug: string; name: string; startsAt: string; city: string | null }
export type DoorTicket = { id: string; hash: string; name: string; tier: string; orderNumber: string; checkedIn: boolean; restricted?: boolean }
export type DoorScanResult =
  | { ok: true; ticket: { id: string; name: string; tier: string; orderNumber: string } }
  | { ok: false; reason: string; message?: string; ticketType?: string; window?: string; scanTime?: string }
export type DoorSyncResult = { ticketId: string; outcome: 'synced' | 'already_checked_in' | 'not_valid' }
export type EventOverview = {
  event: { id: string; slug: string; name: string; startsAt: string; when: string; coverImage: string | null; url: string; inPersonPaymentsEnabled: boolean }
  kpis: { ticketRevenueCents: number; ticketingFeesCents: number; taxCents: number; grossCollectedCents: number; ticketsSold: number; pageVisits: number }
  /** The last 7 days in Central time, oldest first. */
  daily: { day: string; views: number; ticketsSold: number }[]
  scans: { scannedCount: number; totalAdmissions: number; leftCount: number }
}
export type DoorOrderTicket = { id: string; ownerName: string; tier: string; checkedIn: boolean; checkedInAt: string | null }
export type DoorOrder = {
  orderId: string
  orderNumber: string
  buyerName: string
  buyerEmail: string | null
  avatarUrl: string | null
  createdAt: string
  lastScannedAt: string | null
  ticketCount: number
  scannedCount: number
  tickets: DoorOrderTicket[]
}
export type DoorPayment = { clientSecret: string; paymentIntentId: string; amountCents: number; faceCents: number; feeCents: number }

export type BrandTile = { key: string; name: string; tagline: string; image: string | null }

export const api = {
  myRole: (t: TokenGetter) => request<{ role: StaffRole }>('/api/mobile/me/role', t).then((r) => r.role),
  /** `path` is an admin page, like /admin/door-staff. Left out, the link opens the admin home. */
  adminHandoff: (t: TokenGetter, path?: string) => request<{ url: string }>('/api/mobile/admin-handoff', t, { method: 'POST', body: JSON.stringify({ path }) }),
  eventView: (slug: string) => request<{ ok: true }>(`/api/events/${encodeURIComponent(slug)}/view`, undefined, { method: 'POST', body: JSON.stringify({ source: 'app' }) }),
  eventOverview: (t: TokenGetter, eventId: string) => request<EventOverview>(`/api/mobile/admin/events/${encodeURIComponent(eventId)}/overview`, t),
  setInPersonPayments: (t: TokenGetter, eventId: string, inPersonPaymentsEnabled: boolean) =>
    request<{ inPersonPaymentsEnabled: boolean }>(`/api/mobile/admin/events/${encodeURIComponent(eventId)}/overview`, t, { method: 'PATCH', body: JSON.stringify({ inPersonPaymentsEnabled }) }),
  doorEvents: (t: TokenGetter) => request<{ events: DoorEvent[] }>('/api/mobile/door/events', t).then((r) => r.events),
  doorTickets: (t: TokenGetter, eventId: string) =>
    request<{ tickets: DoorTicket[]; generatedAt: string }>(`/api/mobile/door/events/${encodeURIComponent(eventId)}/tickets`, t),
  doorOrders: (t: TokenGetter, eventId: string) =>
    request<{ orders: DoorOrder[]; timeZone: string }>(`/api/mobile/door/events/${encodeURIComponent(eventId)}/orders`, t),
  /** One ticket, or every ticket left on an order. `message` says why any of them could not be checked in. */
  doorOrderCheckIn: (t: TokenGetter, eventId: string, body: { ticketId: string } | { orderId: string }) =>
    request<{ order: DoorOrder; checkedIn: string[]; message: string | null }>(`/api/mobile/door/events/${encodeURIComponent(eventId)}/orders/check-in`, t, { method: 'POST', body: JSON.stringify(body) }),
  doorScan: (t: TokenGetter, eventId: string, token: string) =>
    request<DoorScanResult>('/api/mobile/door/scan', t, { method: 'POST', body: JSON.stringify({ eventId, token }) }),
  doorSync: (t: TokenGetter, eventId: string, scans: { ticketId: string; scannedAt: string }[]) =>
    request<{ results: DoorSyncResult[] }>('/api/mobile/door/sync', t, { method: 'POST', body: JSON.stringify({ eventId, scans }) }),
  terminalToken: (t: TokenGetter) =>
    request<{ secret: string; locationId: string }>('/api/terminal/connection-token', t, { method: 'POST', body: '{}' }),
  terminalReceipt: (t: TokenGetter, body: { paymentIntentId: string; email: string; status: 'approved' | 'declined'; eventName: string }) =>
    request<{ ok: boolean }>('/api/terminal/receipt', t, { method: 'POST', body: JSON.stringify(body) }),
  /** Send `items` for tickets, or `custom` for an amount staff typed in. Never both. */
  terminalPayment: (t: TokenGetter, body: { eventId: string; items?: CartItem[]; custom?: { amountCents: number; note: string }; email: string; phone: string; idempotencyKey: string }) =>
    request<DoorPayment>('/api/terminal/payment-intent', t, { method: 'POST', body: JSON.stringify(body) }),
  brandTiles: () => request<{ brands: BrandTile[] }>('/api/mobile/brands').then((r) => r.brands),
  guestlist: (slug: string, offset = 0) =>
    request<Guestlist>(`/api/mobile/events/${encodeURIComponent(slug)}/guestlist${offset > 0 ? `?offset=${offset}` : ''}`),
  eventTiers: (slug: string) => request<EventTiers>(`/api/mobile/events/${encodeURIComponent(slug)}`),
  quote: (items: CartItem[], signal?: AbortSignal) =>
    request<Quote>('/api/tickets/quote', undefined, { method: 'POST', body: JSON.stringify({ items }), ...(signal ? { signal } : {}) }),
  accessCode: (slug: string, code: string) =>
    request<{ tiers: SheetTier[] }>('/api/mobile/access-code', undefined, { method: 'POST', body: JSON.stringify({ slug, code }) }),
  promo: (eventId: string, code: string, items: CartItem[], t?: TokenGetter) =>
    request<Promo>('/api/tickets/promo-code', t, { method: 'POST', body: JSON.stringify({ eventId, code, items }) }),
  paymentSession: (t: TokenGetter) =>
    request<{ hasSavedCustomer: boolean }>('/api/customer/payment-session', t),
  startPayment: (
    items: CartItem[],
    buyer: Buyer,
    idempotencyKey: string,
    opts: { promoCodeId?: string | null; savePaymentMethod?: boolean; free?: boolean } = {},
    t?: TokenGetter,
  ) =>
    request<PaymentStart>(opts.free ? '/api/tickets/free-order' : '/api/tickets/payment-intent', t, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        items,
        ...buyer,
        promoCodeId: opts.promoCodeId ?? undefined,
        ...(opts.free ? {} : { savePaymentMethod: opts.savePaymentMethod === true }),
      }),
    }),
  paymentStatus: (paymentIntentId: string, clientSecret: string) =>
    request<{ status: 'ready' | 'processing' | 'pending' | 'unauthorized' }>(
      `/api/tickets/return-status?payment_intent=${encodeURIComponent(paymentIntentId)}&payment_intent_client_secret=${encodeURIComponent(clientSecret)}`,
    ),
  orders: (t: TokenGetter) => request<{ orders: OrderSummary[] }>('/api/customer/orders', t).then((r) => r.orders),
  brand: (key: string) => request<BrandPage>(`/api/mobile/brands/${encodeURIComponent(key)}`),
  claim: (t: TokenGetter, email: string) =>
    request<{ message: string }>('/api/customer/claim', t, { method: 'POST', body: JSON.stringify({ email }) }),
  uploadPhoto: async (t: TokenGetter, uri: string, mime: string) => {
    const form = new FormData()
    form.append('file', { uri, name: 'photo.jpg', type: mime } as unknown as Blob)
    const token = await t()
    const photoUrl = `${SITE_URL}/api/customer/photo`
    const res = await fetch(photoUrl, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    })
    warnOnRedirect(photoUrl, res)
    const body = (await res.json().catch(() => ({}))) as { imageUrl?: string; error?: string }
    if (!res.ok) throw new ApiError(res.status, body.error ?? 'Could not upload that photo.')
    return body.imageUrl ?? null
  },
  removePhoto: (t: TokenGetter) => request<{ imageUrl: null }>('/api/customer/photo', t, { method: 'DELETE' }),
  events: () => request<{ events: AppEvent[] }>('/api/mobile/events').then((r) => r.events),
  tickets: (t: TokenGetter, skipCache = false) =>
    request<{ tickets: OwnedTicket[]; emails?: string[] }>('/api/mobile/tickets', t, undefined, skipCache),
  saved: (t: TokenGetter) => request<{ events: SavedEvent[] }>('/api/customer/saved-events', t).then((r) => r.events),
  setSaved: (t: TokenGetter, slug: string, keep: boolean) =>
    request<{ ok: boolean }>('/api/customer/saved-events', t, { method: keep ? 'POST' : 'DELETE', body: JSON.stringify({ slug }) }),
  me: (t: TokenGetter) => request<{ customer: Customer | null }>('/api/auth/customer/me', t).then((r) => r.customer),
  patchMe: (t: TokenGetter, body: CustomerPatch) =>
    request<{ ok: boolean }>('/api/auth/customer/me', t, { method: 'PATCH', body: JSON.stringify(body) }),
}

export function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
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
