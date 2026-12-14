import Constants from 'expo-constants'

export const SITE_URL: string =
  (Constants.expoConfig?.extra?.siteUrl as string | undefined) ?? 'https://lovenrnb.com'

export type BrandKey = 'live' | 'fest' | 'offthewall' | 'closequarterz'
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
export type CqSessionDetail = CqSession & {
  description: string | null
  durationSecs: number | null
  publishedAt: string | null
  secondaryGenres: string[]
  instagramUrl: string | null
  watchUrl: string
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

export type TokenGetter = () => Promise<string | null>

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, getToken?: TokenGetter, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (getToken) {
    const token = await getToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch(`${SITE_URL}${path}`, { ...init, headers: { ...headers, ...(init?.headers as object) } })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(res.status, body?.error ?? `Request failed (${res.status})`)
  }
  return (await res.json()) as T
}

export const api = {
  eventTiers: (slug: string) => request<EventTiers>(`/api/mobile/events/${encodeURIComponent(slug)}`),
  quote: (items: CartItem[]) =>
    request<Quote>('/api/tickets/quote', undefined, { method: 'POST', body: JSON.stringify({ items }) }),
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
  cqSession: (id: string) => request<{ session: CqSessionDetail }>(`/api/mobile/cq/sessions/${encodeURIComponent(id)}`).then((r) => r.session),
  claim: (t: TokenGetter, email: string) =>
    request<{ message: string }>('/api/customer/claim', t, { method: 'POST', body: JSON.stringify({ email }) }),
  uploadPhoto: async (t: TokenGetter, uri: string, mime: string) => {
    const form = new FormData()
    form.append('file', { uri, name: 'photo.jpg', type: mime } as unknown as Blob)
    const token = await t()
    const res = await fetch(`${SITE_URL}/api/customer/photo`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    })
    const body = (await res.json().catch(() => ({}))) as { imageUrl?: string; error?: string }
    if (!res.ok) throw new ApiError(res.status, body.error ?? 'Could not upload that photo.')
    return body.imageUrl ?? null
  },
  removePhoto: (t: TokenGetter) => request<{ imageUrl: null }>('/api/customer/photo', t, { method: 'DELETE' }),
  events: () => request<{ events: AppEvent[] }>('/api/mobile/events').then((r) => r.events),
  tickets: (t: TokenGetter) => request<{ tickets: OwnedTicket[] }>('/api/mobile/tickets', t).then((r) => r.tickets),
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
