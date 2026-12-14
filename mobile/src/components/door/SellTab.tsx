import Constants from 'expo-constants'
import * as Crypto from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { StripeTerminalProvider, useStripeTerminal, type Reader } from '@stripe/stripe-terminal-react-native'
import { api, money, type CartItem, type EventTiers, type Quote, type SheetTier } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { colors, radius } from '@/lib/theme'

/**
 * Tap to Pay needs Apple's entitlement on the app. Until it is added to the build, selling stays off
 * and the screen says so. Turn it on by setting expo.extra.tapToPay to true in app.json.
 */
const TAP_TO_PAY_ENABLED = Constants.expoConfig?.extra?.tapToPay === true

export function SellTab({ eventId, slug }: { eventId: string; slug: string }) {
  const getToken = useTokenGetter()
  const tokenProvider = async () => (await api.terminalToken(getToken)).secret
  return (
    <StripeTerminalProvider tokenProvider={tokenProvider} logLevel="error" localeConfig={{ type: 'cardLanguagePreferenceIfAvailable' }}>
      <Sell eventId={eventId} slug={slug} />
    </StripeTerminalProvider>
  )
}

function Sell({ eventId, slug }: { eventId: string; slug: string }) {
  const getToken = useTokenGetter()
  const readers = useRef<Reader.Type[]>([])
  const { initialize, discoverReaders, connectReader, retrievePaymentIntent, processPaymentIntent } = useStripeTerminal({
    onUpdateDiscoveredReaders: (list) => { readers.current = list },
  })
  const [event, setEvent] = useState<EventTiers | null>(null)
  const [error, setError] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  const [quote, setQuote] = useState<Quote | null>(null)
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const saleKey = useRef(Crypto.randomUUID())

  useEffect(() => {
    api.eventTiers(slug).then(setEvent).catch(() => setError('Could not load tickets.'))
  }, [slug])

  const items: CartItem[] = useMemo(
    () => Object.entries(qty).filter(([, q]) => q > 0).map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity })),
    [qty],
  )

  // The total always comes from the server's quote, the same one the website and checkout use.
  useEffect(() => {
    saleKey.current = Crypto.randomUUID()
    if (items.length === 0) { setQuote(null); return }
    let alive = true
    api.quote(items).then((q) => { if (alive) setQuote(q) }).catch(() => { if (alive) setQuote(null) })
    return () => { alive = false }
  }, [items])

  const tiers: SheetTier[] = useMemo(
    () => (event?.sections ?? []).flatMap((sec) => sec.tiers).filter((t) => t.onSale && t.canAdd),
    [event],
  )
  const change = (t: SheetTier, delta: number) =>
    setQty((cur) => {
      const next = Math.max(0, Math.min(t.maxPurchases, (cur[t.id] ?? 0) + delta))
      return { ...cur, [t.id]: next }
    })

  const charge = async () => {
    if (!quote || busy) return
    setBusy(true)
    setStatus('Starting…')
    try {
      const { locationId } = await api.terminalToken(getToken)
      const init = await initialize()
      if (init.error) throw new Error(init.error.message)
      setStatus('Getting this phone ready for Tap to Pay…')
      const found = await discoverReaders({ discoveryMethod: 'tapToPay' })
      if (found.error) throw new Error(found.error.message)
      const reader = readers.current[0]
      if (!reader) throw new Error('Tap to Pay is not available on this phone.')
      const connected = await connectReader({ discoveryMethod: 'tapToPay', reader, locationId })
      if (connected.error) throw new Error(connected.error.message)

      setStatus('Pricing…')
      const start = await api.terminalPayment(getToken, { eventId, items, email: email.trim(), phone: phone.trim(), idempotencyKey: saleKey.current })
      if (quote && start.amountCents !== quote.totalCents) throw new Error('The price changed. Start the sale again.')
      const got = await retrievePaymentIntent(start.clientSecret)
      if (got.error) throw new Error(got.error.message)
      setStatus(`Hold the card or phone near the top of this phone. ${money(start.amountCents)}`)
      const paid = await processPaymentIntent({ paymentIntent: got.paymentIntent })
      if (paid.error) throw new Error(paid.error.message)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setDone(money(start.amountCents))
      setQty({}); setEmail(''); setPhone('')
      saleKey.current = Crypto.randomUUID()
    } catch (e) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      Alert.alert('Payment not completed', e instanceof Error ? e.message : 'Something went wrong. No charge was made.')
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  if (!event) return <View style={s.center}>{error ? <Text style={s.muted}>{error}</Text> : <ActivityIndicator color={colors.text} />}</View>
  if (done) {
    return (
      <View style={s.center}>
        <Text style={s.ok}>Paid {done}</Text>
        <Text style={s.muted}>The guest is checked in. A QR ticket is sent if you entered an email.</Text>
        <Pressable style={s.btn} onPress={() => setDone(null)}><Text style={s.btnText}>New sale</Text></Pressable>
      </View>
    )
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      {tiers.length === 0 ? <Text style={s.muted}>No tickets are on sale for this event.</Text> : null}
      {tiers.map((t) => (
        <View key={t.id} style={s.tier}>
          <View style={{ flex: 1 }}>
            <Text style={s.tierName}>{t.name}</Text>
            <Text style={s.muted}>{t.allInLabel}</Text>
          </View>
          <View style={s.stepper}>
            <Pressable style={s.step} onPress={() => change(t, -1)}><Text style={s.stepText}>−</Text></Pressable>
            <Text style={s.qty}>{qty[t.id] ?? 0}</Text>
            <Pressable style={s.step} onPress={() => change(t, 1)}><Text style={s.stepText}>+</Text></Pressable>
          </View>
        </View>
      ))}
      <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="Buyer email (optional)" placeholderTextColor="#666" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <TextInput style={s.input} value={phone} onChangeText={setPhone} placeholder="Buyer phone (optional)" placeholderTextColor="#666" keyboardType="phone-pad" />
      {quote ? (
        <View style={s.totals}>
          <Row label="Tickets" value={money(quote.subtotalCents)} />
          <Row label="Service fee (incl. sales tax)" value={money(quote.feeCents)} />
          <Row label="Total" value={money(quote.totalCents)} bold />
        </View>
      ) : null}
      {!TAP_TO_PAY_ENABLED ? <Text style={s.muted}>Tap to Pay is not turned on for this build yet, so selling is off. Scanning works.</Text> : null}
      {status ? <Text style={s.muted}>{status}</Text> : null}
      <Pressable style={[s.btn, (!quote || busy || !TAP_TO_PAY_ENABLED) && { opacity: 0.4 }]} disabled={!quote || busy || !TAP_TO_PAY_ENABLED} onPress={charge}>
        <Text style={s.btnText}>{busy ? 'Working…' : quote ? `Charge ${money(quote.totalCents)} with Tap to Pay` : 'Choose tickets'}</Text>
      </Pressable>
    </ScrollView>
  )
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={[s.rowText, bold && { fontWeight: '800' }]}>{label}</Text>
      <Text style={[s.rowText, bold && { fontWeight: '800' }]}>{value}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  ok: { color: colors.text, fontSize: 32, fontWeight: '900' },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.card, padding: 14 },
  tierName: { color: colors.text, fontWeight: '800', fontSize: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  step: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: colors.text, fontSize: 22, fontWeight: '700' },
  qty: { color: colors.text, fontSize: 18, fontWeight: '800', minWidth: 22, textAlign: 'center' },
  input: { height: 46, backgroundColor: colors.surface, borderRadius: radius.button, paddingHorizontal: 14, color: colors.text, fontSize: 15 },
  totals: { backgroundColor: colors.card, borderRadius: radius.card, padding: 14, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rowText: { color: colors.text, fontSize: 15 },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 14, paddingHorizontal: 20, alignItems: 'center' },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
})
