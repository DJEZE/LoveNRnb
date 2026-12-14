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
export type EventTiers = { eventId: string; slug: string; name: string; startsAt: string; venue: Venue; sections: SheetSection[] }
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
  events: () => request<{ events: AppEvent[] }>('/api/mobile/events').then((r) => r.events),
  tickets: (t: TokenGetter) => request<{ tickets: OwnedTicket[] }>('/api/customer/tickets', t).then((r) => r.tickets),
  saved: (t: TokenGetter) => request<{ events: SavedEvent[] }>('/api/customer/saved-events', t).then((r) => r.events),
  setSaved: (t: TokenGetter, slug: string, keep: boolean) =>
    request<{ ok: boolean }>('/api/customer/saved-events', t, { method: keep ? 'POST' : 'DELETE', body: JSON.stringify({ slug }) }),
  me: (t: TokenGetter) => request<{ customer: Customer | null }>('/api/auth/customer/me', t).then((r) => r.customer),
  patchMe: (t: TokenGetter, body: Partial<Pick<Customer, 'marketingEmail' | 'marketingSms'>>) =>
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
