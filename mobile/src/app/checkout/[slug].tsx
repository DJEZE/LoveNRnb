import { useAuth, useUser } from '@clerk/clerk-expo'
import { useStripe } from '@stripe/stripe-react-native'
import * as Crypto from 'expo-crypto'
import * as Linking from 'expo-linking'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { ApiError, api, formatDate, money, type Buyer, type EventTiers, type Quote, type Tier } from '@/lib/api'
import { colors, radius } from '@/lib/theme'

const GENDERS: { value: Buyer['gender']; label: string }[] = [
  { value: 'FEMALE', label: 'Female' },
  { value: 'MALE', label: 'Male' },
  { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
]

type Phase = 'form' | 'paying' | 'confirming' | 'done' | 'pending'

export default function Checkout() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const { isSignedIn } = useAuth()
  const { user } = useUser()
  const { initPaymentSheet, presentPaymentSheet } = useStripe()

  const [event, setEvent] = useState<EventTiers | null>(null)
  const [loadError, setLoadError] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteBusy, setQuoteBusy] = useState(false)
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState<Buyer['gender'] | null>(null)
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<Phase>('form')
  const attemptKey = useRef<string>(Crypto.randomUUID())

  useEffect(() => {
    api.eventTiers(slug).then(setEvent).catch(() => setLoadError('Could not load tickets. Check your connection.'))
  }, [slug])

  useEffect(() => {
    if (!user) return
    setFirst((v) => v || user.firstName || '')
    setLast((v) => v || user.lastName || '')
    setEmail((v) => v || user.primaryEmailAddress?.emailAddress || '')
  }, [user])

  const items = useMemo(
    () => Object.entries(qty).filter(([, q]) => q > 0).map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity })),
    [qty],
  )
  const cartKey = JSON.stringify(items)

  useEffect(() => {
    attemptKey.current = Crypto.randomUUID()
    if (items.length === 0) { setQuote(null); return }
    setQuoteBusy(true)
    const t = setTimeout(() => {
      api.quote(items).then(setQuote).catch((e) => { setQuote(null); setError(e instanceof ApiError ? e.message : 'Could not price that order.') }).finally(() => setQuoteBusy(false))
    }, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey])

  const step = (tier: Tier, dir: 1 | -1) => {
    setError('')
    setQty((cur) => {
      const now = cur[tier.id] ?? 0
      const cap = Math.min(tier.selectable, tier.maxPerOrder)
      let next = now + dir
      if (dir === 1 && now === 0) next = Math.max(1, tier.minPerOrder)
      if (dir === -1 && now <= tier.minPerOrder) next = 0
      next = Math.max(0, Math.min(next, cap))
      return { ...cur, [tier.id]: next }
    })
  }

  const validate = (): string => {
    if (items.length === 0) return 'Choose at least one ticket.'
    if (!first.trim()) return 'Enter a first name.'
    if (!last.trim()) return 'Enter a last name.'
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
      const start = await api.startPayment(items, buyer, attemptKey.current)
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
      setPhase('confirming')
      const ready = await waitForTickets(start.paymentIntentId, start.clientSecret)
      setPhase(ready ? 'done' : 'pending')
    } catch (e) {
      setPhase('form')
      setError(e instanceof ApiError || e instanceof Error ? e.message : 'Checkout failed. No charge was made.')
    }
  }

  if (loadError) return <View style={s.center}><Text style={s.muted}>{loadError}</Text></View>
  if (!event) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>

  if (phase === 'confirming') {
    return <View style={s.center}><ActivityIndicator color={colors.text} /><Text style={[s.muted, { marginTop: 16 }]}>Payment received. Issuing your tickets…</Text></View>
  }
  if (phase === 'done' || phase === 'pending') {
    return (
      <View style={s.center}>
        <Text style={s.doneTitle}>You&apos;re going!</Text>
        <Text style={s.muted}>
          {phase === 'done' ? 'Your tickets are ready.' : 'Payment received. Your tickets will appear in a moment.'}
        </Text>
        <Text style={[s.muted, { marginTop: 8 }]}>
          {isSignedIn ? 'Find them in My Tickets.' : `Sign in with ${email.trim()} to see your tickets in the app. We also emailed them.`}
        </Text>
        <Pressable
          style={[s.pay, { marginTop: 24, alignSelf: 'stretch' }]}
          onPress={() => { router.dismissAll(); router.replace(isSignedIn ? '/(tabs)/tickets' : '/sign-in') }}
        >
          <Text style={s.payText}>{isSignedIn ? 'View My Tickets' : 'Sign in'}</Text>
        </Pressable>
      </View>
    )
  }

  const busy = phase === 'paying'
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <Text style={s.event}>{event.name}</Text>
        <Text style={s.when}>{formatDate(event.startsAt, event.venue.timezone)} · {event.venue.name}</Text>

        <Text style={s.h}>Tickets</Text>
        {event.tiers.length === 0 && <Text style={s.muted}>No tickets are on sale right now.</Text>}
        {event.tiers.map((tier) => {
          const n = qty[tier.id] ?? 0
          const open = tier.onSale && tier.selectable > 0
          return (
            <View key={tier.id} style={[s.tier, !open && { opacity: 0.5 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.tierName}>{tier.name}</Text>
                <Text style={s.tierPrice}>{money(tier.priceCents)}</Text>
                {!!tier.description && <Text style={s.muted}>{tier.description}</Text>}
                {!open && <Text style={s.soldOut}>{tier.reason ?? 'Not available'}</Text>}
              </View>
              {open && (
                <View style={s.stepper}>
                  <Pressable style={s.stepBtn} onPress={() => step(tier, -1)} disabled={n === 0 || busy}><Text style={s.stepText}>−</Text></Pressable>
                  <Text style={s.qty}>{n}</Text>
                  <Pressable style={s.stepBtn} onPress={() => step(tier, 1)} disabled={busy}><Text style={s.stepText}>+</Text></Pressable>
                </View>
              )}
            </View>
          )
        })}

        <Text style={s.h}>Your info</Text>
        <TextInput style={s.input} value={first} onChangeText={setFirst} placeholder="First name" placeholderTextColor={colors.muted} textContentType="givenName" autoComplete="given-name" />
        <TextInput style={s.input} value={last} onChangeText={setLast} placeholder="Last name" placeholderTextColor={colors.muted} textContentType="familyName" autoComplete="family-name" />
        <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
        <TextInput style={s.input} value={phone} onChangeText={setPhone} placeholder="Phone" placeholderTextColor={colors.muted} keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" />
        <View style={s.genders}>
          {GENDERS.map((g) => (
            <Pressable key={g.value} style={[s.gender, gender === g.value && s.genderOn]} onPress={() => setGender(g.value)}>
              <Text style={[s.genderText, gender === g.value && { color: colors.text }]}>{g.label}</Text>
            </Pressable>
          ))}
        </View>

        {quote && (
          <View style={s.totals}>
            <View style={s.row}><Text style={s.muted}>Tickets</Text><Text style={s.val}>{money(quote.subtotalCents)}</Text></View>
            <View style={s.row}><Text style={s.muted}>Fees</Text><Text style={s.val}>{money(quote.feeCents)}</Text></View>
            <View style={s.row}><Text style={s.totalLabel}>Total</Text><Text style={s.totalVal}>{money(quote.totalCents)}</Text></View>
          </View>
        )}
        {!!error && <Text style={s.err}>{error}</Text>}
        <Pressable
          style={[s.pay, (busy || quoteBusy || !quote) && { opacity: 0.5 }]}
          disabled={busy || quoteBusy || !quote}
          onPress={() => {
            if (quote && quote.totalCents === 0) { Alert.alert('Free tickets', 'Free orders are not available in the app yet.'); return }
            void pay()
          }}
        >
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.payText}>{quote ? `Pay ${money(quote.totalCents)}` : 'Choose tickets'}</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 28 },
  scroll: { padding: 20, gap: 12, paddingBottom: 60 },
  event: { color: colors.text, fontSize: 24, fontWeight: '800' },
  when: { color: colors.gold, fontWeight: '600', marginBottom: 8 },
  h: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 16 },
  muted: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  tier: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 12 },
  tierName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  tierPrice: { color: colors.gold, fontWeight: '700', marginVertical: 2 },
  soldOut: { color: '#ff6b6b', marginTop: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: colors.text, fontSize: 22, fontWeight: '600' },
  qty: { color: colors.text, fontSize: 18, fontWeight: '800', minWidth: 20, textAlign: 'center' },
  input: { backgroundColor: colors.card, color: colors.text, borderRadius: radius.button, padding: 16, fontSize: 16 },
  genders: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  gender: { backgroundColor: colors.card, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.border },
  genderOn: { backgroundColor: colors.red, borderColor: colors.red },
  genderText: { color: colors.muted, fontWeight: '600' },
  totals: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 8, marginTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  val: { color: colors.text },
  totalLabel: { color: colors.text, fontWeight: '800', fontSize: 17 },
  totalVal: { color: colors.text, fontWeight: '800', fontSize: 17 },
  err: { color: '#ff6b6b', marginTop: 4 },
  pay: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 17, alignItems: 'center', marginTop: 8 },
  payText: { color: colors.text, fontWeight: '800', fontSize: 17 },
  doneTitle: { color: colors.text, fontSize: 30, fontWeight: '800', marginBottom: 8 },
})
