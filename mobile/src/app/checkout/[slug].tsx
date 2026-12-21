import { useAuth, useUser } from '@clerk/clerk-expo'
import { Ionicons } from '@expo/vector-icons'
import { PlatformPay, useStripe } from '@stripe/stripe-react-native'
import * as Crypto from 'expo-crypto'
import * as Linking from 'expo-linking'
import { router, useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  ApiError, SITE_URL, api, money,
  type Buyer, type EventTiers, type Promo, type Quote, type SheetSection, type SheetTier,
} from '@/lib/api'
import { colors, radius } from '@/lib/theme'

// The app's own design system (lib/theme.ts). Only the content and flow match the website.
const C = {
  bg: colors.bg,
  red: colors.red,
  gold: colors.gold,
  white: colors.text,
  w80: 'rgba(255,255,255,0.8)',
  w70: 'rgba(255,255,255,0.7)',
  w60: colors.muted,
  w50: colors.muted,
  w45: colors.muted,
  w30: '#666666',
  b10: colors.border,
  b15: colors.border,
  b20: colors.border,
  s03: colors.card,
  s04: colors.surface,
  green: '#4ade80',
}

const GENDERS: { value: Buyer['gender']; label: string }[] = [
  { value: 'FEMALE', label: 'Female' },
  { value: 'MALE', label: 'Male' },
  { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
]

type Step = 'tickets' | 'checkout'
type Phase = 'form' | 'paying' | 'confirming' | 'done' | 'pending'
type Method = 'apple_pay' | 'card'

// Same stepping rule as the website sheet (lib/tickets/sheet-quantity.ts). Quantities are tickets.
function stepTickets(current: number, size: number, dir: 'add' | 'remove', minPurchases: number, maxPurchases: number) {
  const per = Math.max(size, 1)
  const minTickets = Math.max(minPurchases, 1) * per
  const maxTickets = Math.max(0, maxPurchases) * per
  if (dir === 'add') {
    if (maxTickets < minTickets) return current
    if (current <= 0) return minTickets
    return Math.min(maxTickets, current + per)
  }
  if (current <= minTickets) return 0
  return Math.max(0, current - per)
}

const openSite = (path: string) => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)

export default function Checkout() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const { isSignedIn, getToken } = useAuth()
  const { user } = useUser()
  const { initPaymentSheet, presentPaymentSheet, confirmPlatformPayPayment, isPlatformPaySupported } = useStripe()
  const insets = useSafeAreaInsets()

  const [event, setEvent] = useState<EventTiers | null>(null)
  const [extra, setExtra] = useState<SheetTier[]>([])
  const [loadError, setLoadError] = useState('')
  const [step, setStep] = useState<Step>('tickets')
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [qty, setQty] = useState<Record<string, number>>({})
  const [agreed, setAgreed] = useState(false)
  const [code, setCode] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState('')

  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [promoText, setPromoText] = useState('')
  const [promo, setPromo] = useState<Promo | null>(null)
  const [promoError, setPromoError] = useState('')
  const [promoBusy, setPromoBusy] = useState(false)

  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState<Buyer['gender'] | null>(null)
  const [method, setMethod] = useState<Method>('card')
  const [applePayOk, setApplePayOk] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [hasSavedCustomer, setHasSavedCustomer] = useState(false)
  const [saveCard, setSaveCard] = useState(false)
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<Phase>('form')
  const attemptKey = useRef<string>(Crypto.randomUUID())

  useEffect(() => {
    api.eventTiers(slug).then(setEvent).catch(() => setLoadError('Could not load tickets. Check your connection.'))
  }, [slug])

  useEffect(() => {
    isPlatformPaySupported()
      .then((ok) => { setApplePayOk(ok); if (ok) setMethod('apple_pay') })
      .catch(() => {})
  }, [isPlatformPaySupported])

  useEffect(() => {
    if (!isSignedIn) return
    api.paymentSession(getToken).then((r) => setHasSavedCustomer(r.hasSavedCustomer)).catch(() => {})
  }, [isSignedIn, getToken])

  useEffect(() => {
    if (!user) return
    setFirst((v) => v || user.firstName || '')
    setLast((v) => v || user.lastName || '')
    setEmail((v) => v || user.primaryEmailAddress?.emailAddress || '')
  }, [user])

  // Unlocked access-code tiers land in the loose "Tickets" section, like the website.
  const sections: SheetSection[] = useMemo(() => {
    if (!event) return []
    if (extra.length === 0) return event.sections
    const known = new Set(event.sections.flatMap((s) => s.tiers.map((t) => t.id)))
    const add = extra.filter((t) => !known.has(t.id))
    if (add.length === 0) return event.sections
    const loose = event.sections.find((s) => s.id === 'tickets')
    if (loose) {
      return event.sections.map((s) => (s === loose ? { ...s, tiers: [...s.tiers, ...add], count: s.count + add.length } : s))
    }
    return [...event.sections, { id: 'tickets', label: 'Tickets', count: add.length, fromLabel: null, tiers: add }]
  }, [event, extra])

  const tierById = useMemo(() => {
    const map = new Map<string, SheetTier>()
    sections.forEach((s) => s.tiers.forEach((t) => map.set(t.id, t)))
    return map
  }, [sections])

  const lines = useMemo(() => {
    const out: { tier: SheetTier; tickets: number; quantity: number }[] = []
    for (const [id, tickets] of Object.entries(qty)) {
      const tier = tierById.get(id)
      if (!tier || tickets <= 0 || tickets % Math.max(tier.size, 1) !== 0) continue
      out.push({ tier, tickets, quantity: tickets / Math.max(tier.size, 1) })
    }
    return out
  }, [qty, tierById])
  const items = useMemo(() => lines.map((l) => ({ ticketTypeId: l.tier.id, quantity: l.quantity })), [lines])
  const cartKey = JSON.stringify(items)
  const ticketCount = lines.reduce((n, l) => n + l.tickets, 0)

  // Every price comes from the server quote. The app never calculates a fee or a total.
  useEffect(() => {
    attemptKey.current = Crypto.randomUUID()
    setPromo(null)
    setPromoError('')
    if (items.length === 0) { setQuote(null); return }
    setQuoting(true)
    const t = setTimeout(() => {
      api.quote(items)
        .then((q) => { setQuote(q); setError('') })
        .catch((e) => { setQuote(null); setError(e instanceof ApiError ? e.message : 'Could not price that order.') })
        .finally(() => setQuoting(false))
    }, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey])

  const feeCents = promo ? promo.feeCents : quote?.feeCents
  const totalCents = promo ? promo.totalCents : quote?.totalCents
  // Free when a promo brings the total to $0, or when every ticket picked is already $0 (like "Ladies free").
  // The server decides; this only picks the free checkout (no card) instead of the card sheet.
  const allTicketsFree = !!quote && quote.ticketCount > 0 && quote.subtotalCents === 0
  const isFree = totalCents === 0 && (promo !== null || allTicketsFree)

  const change = (tier: SheetTier, dir: 'add' | 'remove') => {
    setError('')
    setQty((cur) => ({ ...cur, [tier.id]: stepTickets(cur[tier.id] ?? 0, tier.size, dir, tier.minPurchases, tier.maxPurchases) }))
  }

  const unlock = async () => {
    const trimmed = code.trim()
    if (!trimmed || !event) return
    setUnlocking(true)
    setUnlockError('')
    try {
      const { tiers } = await api.accessCode(event.slug, trimmed)
      if (tiers.length === 0) { setUnlockError('That code did not unlock a ticket.'); return }
      setExtra((cur) => {
        const seen = new Set(cur.map((t) => t.id))
        return [...cur, ...tiers.filter((t) => !seen.has(t.id))]
      })
      setOpen((cur) => ({ ...cur, tickets: true }))
      setCode('')
    } catch (e) {
      setUnlockError(e instanceof ApiError ? e.message : 'Could not check that code.')
    } finally {
      setUnlocking(false)
    }
  }

  const applyPromo = async () => {
    const trimmed = promoText.trim().toUpperCase()
    if (!trimmed || !event) return
    setPromoBusy(true)
    setPromoError('')
    try {
      setPromo(await api.promo(event.eventId, trimmed, items, isSignedIn ? getToken : undefined))
      setPromoText('')
      attemptKey.current = Crypto.randomUUID()
    } catch (e) {
      setPromoError(e instanceof ApiError ? e.message : 'Could not check that code.')
    } finally {
      setPromoBusy(false)
    }
  }

  const validate = (): string => {
    if (items.length === 0) return 'Choose at least one ticket.'
    if (!first.trim() || first.trim().length > 60) return 'Enter a first name.'
    if (!last.trim() || last.trim().length > 60) return 'Enter a last name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.'
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10 || digits.length > 15) return 'Enter a valid phone number.'
    if (!gender) return 'Choose a gender to pay.'
    return ''
  }

  const waitForTickets = useCallback(async (intentId: string, secret: string) => {
    for (let i = 0; i < 20; i++) {
      try {
        const res = await api.paymentStatus(intentId, secret)
        if (res.status === 'ready') return true
      } catch {}
      await new Promise((r) => setTimeout(r, 1500))
    }
    return false
  }, [])

  const pay = async () => {
    const problem = validate()
    if (problem) { setError(problem); return }
    setError('')
    setPhase('paying')
    try {
      const buyer: Buyer = { firstName: first.trim(), lastName: last.trim(), email: email.trim(), phone: phone.trim(), gender: gender! }
      const start = await api.startPayment(
        items, buyer, attemptKey.current,
        { promoCodeId: promo?.promoCodeId, savePaymentMethod: saveCard && isSignedIn === true && !hasSavedCustomer, free: isFree },
        isSignedIn ? getToken : undefined,
      )
      if (!isFree) {
        if (method === 'apple_pay' && applePayOk) {
          const res = await confirmPlatformPayPayment(start.clientSecret, {
            applePay: {
              cartItems: [{
                paymentType: PlatformPay.PaymentType.Immediate,
                label: 'LoveNRnB',
                amount: (start.amountCents / 100).toFixed(2),
              }],
              merchantCountryCode: 'US',
              currencyCode: start.currency.toUpperCase(),
            },
          })
          if (res.error) {
            setPhase('form')
            if (res.error.code !== 'Canceled') setError(res.error.message)
            return
          }
        } else {
          const init = await initPaymentSheet({
            paymentIntentClientSecret: start.clientSecret,
            merchantDisplayName: 'LoveNRnB',
            applePay: { merchantCountryCode: 'US' },
            defaultBillingDetails: { name: `${buyer.firstName} ${buyer.lastName}`, email: buyer.email, phone: buyer.phone },
            returnURL: Linking.createURL('stripe-redirect'),
            allowsDelayedPaymentMethods: false,
          })
          if (init.error) throw new Error(init.error.message)
          const result = await presentPaymentSheet()
          if (result.error) {
            setPhase('form')
            if (result.error.code !== 'Canceled') setError(result.error.message)
            return
          }
        }
      }
      setPhase('confirming')
      const ready = await waitForTickets(start.paymentIntentId, start.clientSecret)
      setPhase(ready ? 'done' : 'pending')
    } catch (e) {
      setPhase('form')
      setError(e instanceof ApiError || e instanceof Error ? e.message : 'Checkout failed. No charge was made.')
    }
  }

  const close = () => router.back()

  if (loadError) return <View style={s.center}><Text style={s.muted}>{loadError}</Text></View>
  if (!event) return <View style={s.center}><ActivityIndicator color={C.white} /></View>

  if (phase === 'confirming') {
    return <View style={s.center}><ActivityIndicator color={C.white} /><Text style={[s.muted, { marginTop: 16 }]}>Payment received. Issuing your tickets…</Text></View>
  }
  if (phase === 'done' || phase === 'pending') {
    return (
      <View style={s.center}>
        <Text style={s.doneTitle}>You&apos;re going!</Text>
        <Text style={s.muted}>{phase === 'done' ? 'Your tickets are ready.' : 'Payment received. Your tickets will appear in a moment.'}</Text>
        <Text style={[s.muted, { marginTop: 8 }]}>
          {isSignedIn ? 'Find them in My Tickets.' : `Sign in with ${email.trim()} to see your tickets in the app. We also emailed them.`}
        </Text>
        <Pressable
          style={[s.cta, { marginTop: 24, alignSelf: 'stretch' }]}
          onPress={() => { router.dismissAll(); router.replace(isSignedIn ? '/(tabs)/tickets' : '/sign-in') }}
        >
          <Text style={s.ctaText}>{isSignedIn ? 'View My Tickets' : 'Sign in'}</Text>
        </Pressable>
      </View>
    )
  }

  const busy = phase === 'paying'
  const header = (
    <View style={[s.header, { paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 8 }]}>
      {step === 'checkout' ? (
        <Pressable onPress={() => { setStep('tickets'); setError('') }} hitSlop={12} accessibilityLabel="Back" style={s.headerBtn}>
          <Ionicons name="arrow-back" size={22} color={C.w70} />
        </Pressable>
      ) : <View style={s.headerBtn} />}
      <Text style={s.title}>{step === 'tickets' ? 'Tickets' : 'Checkout'}</Text>
      <Pressable onPress={close} hitSlop={12} accessibilityLabel="Close" style={[s.headerBtn, { alignItems: 'flex-end' }]}>
        <Ionicons name="close" size={26} color={C.w70} />
      </Pressable>
    </View>
  )

  if (step === 'tickets') {
    const blocked = ticketCount < 1 ? 'Select a ticket to continue.' : !agreed ? 'Agree to the terms to continue.' : null
    const label = ticketCount < 1 ? 'Select tickets' : quote && !quoting ? `Continue · ${money(quote.totalCents)}` : 'Continue'
    const canContinue = !blocked && !!quote && !quoting
    return (
      <View style={s.screen}>
        {header}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {sections.length === 0 ? <Text style={[s.muted, { paddingVertical: 24, textAlign: 'left' }]}>No public tickets are on sale.</Text> : null}
          {sections.map((section) => {
            // Tickets that are not in a group stand on their own, with no group bubble around them.
            if (section.id === 'tickets') {
              return (
                <View key={section.id} style={{ gap: 8, marginBottom: 12 }}>
                  {section.tiers.map((tier) => <TierCard key={tier.id} tier={tier} qty={qty[tier.id] ?? 0} onStep={(d) => change(tier, d)} />)}
                </View>
              )
            }
            const isOpen = open[section.id] === true
            return (
              <View key={section.id} style={s.group}>
                <Pressable onPress={() => setOpen((cur) => ({ ...cur, [section.id]: !isOpen }))} style={s.groupHead} accessibilityState={{ expanded: isOpen }}>
                  <Text style={s.groupLabel}>{section.label}<Text style={{ color: C.w45 }}>{'  '}{section.tiers.length}</Text></Text>
                  {section.fromLabel ? <Text style={s.from}>{section.fromLabel}</Text> : <View style={{ flex: 1 }} />}
                  <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={C.w50} />
                </Pressable>
                {isOpen ? (
                  <View style={{ marginTop: 12, gap: 8 }}>
                    {section.tiers.map((tier) => <TierCard key={tier.id} tier={tier} qty={qty[tier.id] ?? 0} onStep={(d) => change(tier, d)} />)}
                  </View>
                ) : null}
              </View>
            )
          })}

          <View style={[s.group, { marginTop: 0 }]}>
            <Text style={s.eyebrow}>ACCESS CODE</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                value={code}
                onChangeText={setCode}
                placeholder="Code"
                placeholderTextColor={C.w30}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                onSubmitEditing={unlock}
                accessibilityLabel="Access code"
              />
              <Pressable onPress={unlock} disabled={unlocking || code.trim().length === 0} style={[s.outlineBtn, (unlocking || code.trim().length === 0) && { opacity: 0.4 }]}>
                <Text style={s.outlineBtnText}>{unlocking ? 'CHECKING' : 'UNLOCK'}</Text>
              </Pressable>
            </View>
            {unlockError ? <Text style={s.err}>{unlockError}</Text> : null}
          </View>
        </ScrollView>

        <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable onPress={() => setAgreed((v) => !v)} style={s.agreeRow} accessibilityRole="checkbox" accessibilityState={{ checked: agreed }}>
            <View style={[s.box, agreed && { backgroundColor: C.red, borderColor: C.red }]}>{agreed ? <Ionicons name="checkmark" size={14} color={C.white} /> : null}</View>
            <Text style={s.agreeText}>
              I agree to the{' '}
              <Text style={s.link} onPress={() => openSite('/terms')}>Terms</Text> and{' '}
              <Text style={s.link} onPress={() => openSite('/refund-policy')}>Refund Policy</Text>. All sales are final unless we cancel or postpone.
            </Text>
          </Pressable>
          {blocked ? <Text style={s.hint}>{blocked}</Text> : null}
          {error ? <Text style={s.err}>{error}</Text> : null}
          <Pressable style={[s.cta, !canContinue && { opacity: 0.4 }]} disabled={!canContinue} onPress={() => { setError(''); setStep('checkout') }}>
            <Text style={s.ctaText}>{label}</Text>
          </Pressable>
        </View>
      </View>
    )
  }

  // Step 2: Checkout
  const methodLabel = method === 'apple_pay' ? 'Apple Pay' : 'Pay with card'
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          {lines.map((l) => (
            <View key={l.tier.id} style={s.lineRow}>
              <View style={s.lineName}>
                <Text style={s.lineText} numberOfLines={1}>{l.tier.name}</Text>
                <View style={s.badge}><Text style={s.badgeText}>{l.tickets}</Text></View>
              </View>
              <Text style={s.price}>{money(l.tier.priceCents * l.quantity)}</Text>
            </View>
          ))}
        </View>

        <View style={s.promoRow}>
          {promo ? (
            <>
              <Pressable onPress={() => { setPromo(null); attemptKey.current = Crypto.randomUUID() }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={[s.small, { color: C.green }]}>Promo: {promo.code}</Text>
                <Ionicons name="close" size={14} color={C.green} />
              </Pressable>
              <Text style={[s.small, { color: C.green }]}>-{money(promo.discountCents)}</Text>
            </>
          ) : (
            <>
              <TextInput
                style={[s.input, { flex: 1, height: 40, fontSize: 14 }]}
                value={promoText}
                onChangeText={setPromoText}
                placeholder="Promo code"
                placeholderTextColor={C.w30}
                autoCapitalize="characters"
                autoCorrect={false}
                onSubmitEditing={applyPromo}
              />
              <Pressable onPress={applyPromo} disabled={promoBusy || !promoText.trim() || !quote} style={[s.outlineBtn, { height: 40, paddingHorizontal: 14 }, (promoBusy || !promoText.trim() || !quote) && { opacity: 0.4 }]}>
                <Text style={[s.outlineBtnText, { fontSize: 11 }]}>{promoBusy ? 'CHECKING' : 'APPLY'}</Text>
              </Pressable>
            </>
          )}
        </View>
        {promoError ? <Text style={s.err}>{promoError}</Text> : null}

        <View style={[s.lineRow, { marginTop: 10 }]}>
          <Text style={[s.lineText, { color: C.w60 }]}>Service fee (incl. sales tax)</Text>
          <Text style={[s.lineText, { color: C.w60 }]}>{feeCents !== undefined ? money(feeCents) : '—'}</Text>
        </View>

        <View style={s.divider} />

        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TextInput style={[s.input, { flex: 1 }]} value={first} onChangeText={setFirst} placeholder="First name" placeholderTextColor={C.w30} autoComplete="given-name" textContentType="givenName" />
          <TextInput style={[s.input, { flex: 1 }]} value={last} onChangeText={setLast} placeholder="Last name" placeholderTextColor={C.w30} autoComplete="family-name" textContentType="familyName" />
        </View>
        <TextInput style={[s.input, { marginTop: 6 }]} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={C.w30} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
        <Text style={s.fieldHint}>your tickets are sent here</Text>
        <TextInput style={[s.input, { marginTop: 6 }]} value={phone} onChangeText={setPhone} placeholder="Phone" placeholderTextColor={C.w30} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />

        <Text style={[s.legend, { marginTop: 12 }]}>GENDER</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
          {GENDERS.map((g) => {
            const on = gender === g.value
            return (
              <Pressable key={g.value} onPress={() => setGender(g.value)} style={[s.seg, on ? { backgroundColor: C.red } : { backgroundColor: C.s03 }]} accessibilityState={{ selected: on }}>
                <Text style={[s.segText, { color: on ? C.white : C.w80 }]}>{g.label}</Text>
              </Pressable>
            )
          })}
        </View>

        {!isFree ? (
          <>
            <Text style={[s.small, { color: C.w45, marginTop: 12 }]}>Payment method</Text>
            <Pressable onPress={() => setMenuOpen((v) => !v)} style={s.method}>
              <Text style={s.lineText}>{methodLabel}</Text>
              <Ionicons name="chevron-down" size={16} color={C.w50} />
            </Pressable>
            {menuOpen ? (
              <View style={s.menu}>
                {applePayOk ? (
                  <Pressable style={s.menuItem} onPress={() => { setMethod('apple_pay'); setMenuOpen(false) }}>
                    <Text style={s.lineText}>Apple Pay</Text>
                  </Pressable>
                ) : null}
                <Pressable style={s.menuItem} onPress={() => { setMethod('card'); setMenuOpen(false) }}>
                  <Text style={s.lineText}>Pay with card</Text>
                </Pressable>
              </View>
            ) : null}
          </>
        ) : null}

        {isSignedIn && !hasSavedCustomer && !isFree ? (
          <Pressable onPress={() => setSaveCard((v) => !v)} style={[s.agreeRow, { marginTop: 12 }]} accessibilityRole="checkbox" accessibilityState={{ checked: saveCard }}>
            <View style={[s.box, saveCard && { backgroundColor: C.red, borderColor: C.red }]}>{saveCard ? <Ionicons name="checkmark" size={14} color={C.white} /> : null}</View>
            <Text style={s.agreeText}>Save this card for next time. Stripe stores the card. We only do this if you check this box.</Text>
          </Pressable>
        ) : null}

        {error ? <Text style={[s.err, { fontSize: 14 }]}>{error}</Text> : null}

        <View style={[s.lineRow, { marginTop: 16 }]}>
          <Text style={s.total}>Total due</Text>
          <Text style={s.totalPrice}>{totalCents !== undefined ? money(totalCents) : '—'}</Text>
        </View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable style={[s.cta, (busy || totalCents === undefined) && { opacity: 0.4 }]} disabled={busy || totalCents === undefined} onPress={pay}>
          {busy ? <ActivityIndicator color={C.white} /> : (
            <Text style={s.ctaText}>{isFree ? 'Get tickets' : `Pay ${money(totalCents ?? 0)}`}</Text>
          )}
        </Pressable>
        <Text style={s.consent}>
          By continuing you agree to our{' '}
          <Text style={s.consentLink} onPress={() => openSite('/terms#marketing-emails-and-text-messages')}>Terms</Text>
          , including LoveNRnB event emails and texts. Msg &amp; data rates may apply. Reply STOP to opt out.
        </Text>
      </View>
    </KeyboardAvoidingView>
  )
}

function TierCard({ tier, qty, onStep }: { tier: SheetTier; qty: number; onStep: (d: 'add' | 'remove') => void }) {
  const maxTickets = tier.maxPurchases * Math.max(tier.size, 1)
  return (
    <View style={[s.tier, !tier.canAdd && { opacity: 0.6 }]}>
      <View style={s.tierTop}>
        <Text style={[s.lineText, { flex: 1 }]}>{tier.name}</Text>
        {tier.canAdd ? (
          qty > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pressable onPress={() => onStep('remove')} style={s.stepBtn} accessibilityLabel={`Remove ${tier.name}`}><Text style={s.stepText}>−</Text></Pressable>
              <Text style={s.qty}>{qty}</Text>
              <Pressable onPress={() => onStep('add')} disabled={qty >= maxTickets} style={[s.stepBtn, qty >= maxTickets && { opacity: 0.3 }]} accessibilityLabel={`Add ${tier.name}`}><Text style={s.stepText}>+</Text></Pressable>
            </View>
          ) : (
            <Pressable onPress={() => onStep('add')} style={s.stepBtn} accessibilityLabel={`Add ${tier.name}`}><Text style={s.stepText}>+</Text></Pressable>
          )
        ) : <Text style={[s.small, { color: 'rgba(255,255,255,0.4)' }]}>{tier.saleLabel}</Text>}
      </View>
      <View style={s.tierDivider} />
      <Text style={s.price}>
        {tier.allInLabel}
        {tier.allInLabel === 'Free' ? null : <Text style={{ color: C.w45, fontWeight: '400' }}> incl. {tier.feeLabel} fees</Text>}
      </Text>
      {tier.size > 1 ? (
        <View style={s.pack}><Ionicons name="cart-outline" size={12} color={C.w70} /><Text style={s.packText}>{tier.size} pack</Text></View>
      ) : null}
      {tier.description ? <Text style={[s.small, { color: C.w45, marginTop: 8 }]}>{tier.description}</Text> : null}
      {!tier.onSale && tier.reason ? <Text style={[s.small, { color: 'rgba(255,255,255,0.4)', marginTop: 8 }]}>{tier.reason}</Text> : null}
    </View>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { color: C.w60, fontSize: 14, textAlign: 'center' },
  doneTitle: { color: C.white, fontSize: 28, fontWeight: '800', marginBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 12 },
  headerBtn: { width: 40 },
  title: { flex: 1, textAlign: 'center', color: C.white, fontSize: 18, fontWeight: '800' },
  group: { backgroundColor: C.s03, borderRadius: radius.card, padding: 14, marginBottom: 12 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  groupLabel: { color: C.white, fontSize: 16, fontWeight: '800' },
  from: { marginLeft: 'auto', color: C.gold, fontSize: 13, fontWeight: '700' },
  tier: { backgroundColor: C.s04, borderRadius: radius.button, padding: 14 },
  tierTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tierDivider: { height: 1, backgroundColor: C.b10, marginVertical: 12 },
  stepBtn: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: C.b10, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: C.white, fontSize: 20, fontWeight: '700', lineHeight: 24 },
  qty: { width: 24, textAlign: 'center', color: C.white, fontSize: 15, fontWeight: '700' },
  pack: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 8, backgroundColor: C.b10, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  packText: { color: C.w70, fontSize: 11 },
  eyebrow: { color: C.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 },
  input: { height: 46, backgroundColor: C.s04, borderRadius: radius.button, paddingHorizontal: 14, color: C.white, fontSize: 15 },
  outlineBtn: { height: 46, paddingHorizontal: 16, borderRadius: radius.button, backgroundColor: C.b10, alignItems: 'center', justifyContent: 'center' },
  outlineBtnText: { color: C.white, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  footer: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: 'rgba(0,0,0,0.92)' },
  agreeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  box: { width: 20, height: 20, borderWidth: 1, borderColor: C.w60, borderRadius: 6, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  agreeText: { flex: 1, color: C.w60, fontSize: 12, lineHeight: 17 },
  link: { color: C.gold, textDecorationLine: 'underline' },
  hint: { color: C.w60, fontSize: 12, marginTop: 8 },
  err: { color: C.red, fontSize: 13, marginTop: 8 },
  cta: { backgroundColor: C.red, paddingVertical: 16, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  ctaText: { color: C.white, fontSize: 17, fontWeight: '800' },
  lineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  lineName: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  lineText: { color: C.white, fontSize: 15 },
  price: { color: C.gold, fontSize: 15, fontWeight: '700' },
  badge: { backgroundColor: C.b10, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1 },
  badgeText: { color: C.white, fontSize: 12 },
  promoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 12 },
  small: { fontSize: 12 },
  divider: { height: 1, backgroundColor: C.b10, marginVertical: 14 },
  fieldHint: { color: C.w60, fontSize: 12, marginTop: 4 },
  legend: { color: C.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  seg: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: radius.button },
  segText: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  method: { marginTop: 6, height: 48, backgroundColor: C.s03, borderRadius: radius.button, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  menu: { marginTop: 4, backgroundColor: C.s03, borderRadius: radius.button, overflow: 'hidden' },
  menuItem: { paddingHorizontal: 14, paddingVertical: 12 },
  total: { color: C.white, fontSize: 18, fontWeight: '800' },
  totalPrice: { color: C.gold, fontSize: 18, fontWeight: '800' },
  consent: { color: C.w60, fontSize: 11, textAlign: 'center', marginTop: 8, lineHeight: 15 },
  consentLink: { color: C.gold, textDecorationLine: 'underline' },
})
