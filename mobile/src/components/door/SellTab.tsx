import * as Crypto from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useStripeTerminal } from '@stripe/stripe-terminal-react-native'
import { TapToPayProgress } from '@/components/door/TapToPaySetup'
import { ApiError, api, money, type CartItem, type EventTiers, type Quote, type SheetTier } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { CUSTOM_NOTE_MAX, customAmountProblem, doorPriceLabel, parseDollars } from '@/lib/custom-ticket'
import { QUOTE_WAIT_MS, cartKey, createQuoter, estimateCents } from '@/lib/door-quote'
import { TAP_TO_PAY_ENABLED, useTapToPay } from '@/lib/tap-to-pay'
import { asTapToPayError, classifyTapToPayError } from '@/lib/tap-to-pay-errors'
import { startSaleWatch } from '@/lib/tap-to-pay-failure'
import { useStaffRole } from '@/lib/staff'
import { colors, radius } from '@/lib/theme'

const quoteProblem = (e: unknown) => (e instanceof ApiError && e.status < 500 ? e.message : 'Could not get the price. Check the signal and try again.')

type Phase = 'cart' | 'preparing' | 'waiting' | 'processing' | 'approved' | 'failed'

export function SellTab(props: { eventId: string; slug: string; eventName: string }) {
  // Without the Tap to Pay entitlement in this build there is no Terminal provider, so selling stays off.
  if (!TAP_TO_PAY_ENABLED) {
    return (
      <View style={s.center}>
        <Text style={s.muted}>Tap to Pay is not turned on for this build yet, so selling is off. Scanning works.</Text>
      </View>
    )
  }
  return <Sell {...props} />
}

function Sell({ eventId, slug, eventName }: { eventId: string; slug: string; eventName: string }) {
  const getToken = useTokenGetter()
  const role = useStaffRole()
  const tapToPay = useTapToPay()
  const { retrievePaymentIntent, processPaymentIntent } = useStripeTerminal()
  const [event, setEvent] = useState<EventTiers | null>(null)
  const [error, setError] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  // Every cart the server has priced, so going back to one is instant.
  const [quotes, setQuotes] = useState<Record<string, Quote>>({})
  const [lastTotal, setLastTotal] = useState<number | null>(null)
  const [quoteError, setQuoteError] = useState<{ key: string; message: string } | null>(null)
  // The button was pressed before the price arrived; the sale starts when it does.
  const [pricing, setPricing] = useState(false)
  const press = useRef(0)
  const priceChanged = useRef(false)
  const [custom, setCustom] = useState(false)
  const [customAmount, setCustomAmount] = useState('')
  const [customNote, setCustomNote] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [phase, setPhase] = useState<Phase>('cart')
  const [hint, setHint] = useState('')
  const [failure, setFailure] = useState('')
  const [paid, setPaid] = useState<{ id: string; amountCents: number } | null>(null)
  const [attempt, setAttempt] = useState<{ id: string; amountCents: number } | null>(null)
  const saleKey = useRef(Crypto.randomUUID())
  // Lets a failed sale know whether this screen is still here to show it.
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const busy = phase === 'preparing' || phase === 'waiting' || phase === 'processing'

  useEffect(() => {
    api.eventTiers(slug).then(setEvent).catch(() => setError('Could not load tickets.'))
  }, [slug])

  const items: CartItem[] = useMemo(
    () => Object.entries(qty).filter(([, q]) => q > 0).map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity })),
    [qty],
  )

  const key = cartKey(items)
  const quote = quotes[key] ?? null
  const [quoter] = useState(() => createQuoter(api.quote))
  // Saved under its own cart, so a late answer for an older cart never replaces the current total.
  const getQuote = useCallback(async (cart: CartItem[]) => {
    const q = await quoter(cart)
    setQuotes((cur) => ({ ...cur, [cartKey(cart)]: q }))
    setLastTotal(q.totalCents)
    return q
  }, [quoter])

  useEffect(() => { saleKey.current = Crypto.randomUUID() }, [items])

  // The amount charged always comes from the server's quote, the same one the website and checkout use.
  useEffect(() => {
    if (items.length === 0 || quote) return
    let alive = true
    const timer = setTimeout(() => {
      getQuote(items).catch((e) => { if (alive) setQuoteError({ key, message: quoteProblem(e) }) })
    }, QUOTE_WAIT_MS)
    return () => { alive = false; clearTimeout(timer) }
  }, [items, key, quote, getQuote])

  // As soon as the customer taps and the reader starts working, swap "hold near the phone" for "Processing…".
  useEffect(() => {
    if (phase === 'waiting' && tapToPay.paymentStatus === 'processing') setPhase('processing')
  }, [phase, tapToPay.paymentStatus])

  const tiers: SheetTier[] = useMemo(
    () => (event?.sections ?? []).flatMap((sec) => sec.tiers).filter((t) => t.onSale && t.canAdd),
    [event],
  )
  const customCents = custom ? parseDollars(customAmount) : null
  const customProblem = custom ? customAmountProblem(customCents) : null
  // Tickets: the server's quote. Custom: exactly what staff typed, nothing added.
  const totalCents = custom ? (customProblem ? null : customCents) : quote?.totalCents ?? null
  // On screen only: the tickets' own all-in prices until the server's total arrives.
  const loading = !custom && items.length > 0 && !quote
  const shownCents = loading ? estimateCents(items, tiers) ?? lastTotal : totalCents
  const priceProblem = loading && quoteError?.key === key ? quoteError.message : ''
  /** Changing the sale while the button waits for a price calls that press off. */
  const stopWaiting = () => { press.current += 1; setPricing(false) }
  const toggleCustom = () => {
    stopWaiting()
    setHint('')
    setQty({})
    setCustomAmount(''); setCustomNote('')
    setCustom((on) => !on)
    saleKey.current = Crypto.randomUUID()
  }
  const change = (t: SheetTier, delta: number) => {
    stopWaiting()
    setQuoteError(null)
    setHint('')
    setQty((cur) => ({ ...cur, [t.id]: Math.max(0, Math.min(t.maxPurchases, (cur[t.id] ?? 0) + delta)) }))
  }

  const showFailure = (message: string) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    setFailure(message)
    setPhase('failed')
  }

  const charge = async () => {
    if (busy) return
    if (customProblem) { setHint(customProblem); return }
    if (!custom && items.length === 0) { setHint('Choose at least one ticket first.'); return }
    setHint('')
    let total = totalCents
    if (total === null) {
      const mine = ++press.current
      setQuoteError(null)
      setPricing(true)
      try {
        total = (await getQuote(items)).totalCents
      } catch (e) {
        if (press.current === mine) { setPricing(false); setHint(quoteProblem(e)) }
        return
      }
      if (press.current !== mine || !mounted.current) return
      setPricing(false)
    }
    setAttempt(null)
    setPhase('preparing')
    // Until this sale has a result on screen, a failure is also saved and sent as a phone notification.
    const watch = startSaleWatch({ amount: money(total), eventName, isOnScreen: () => mounted.current })
    const fail = (message: string) => { showFailure(message); watch.failed(message) }
    try {
      // Setup is normally done already (it runs when the app opens). If not, this finishes it and shows progress.
      const ready = await tapToPay.connect()
      if (!ready.ok) { fail(ready.message || 'Tap to Pay could not start.'); return }
      const start = await api.terminalPayment(getToken, {
        eventId,
        ...(custom ? { custom: { amountCents: total, note: customNote.trim() } } : { items }),
        email: email.trim(), phone: phone.trim(), idempotencyKey: saleKey.current,
      })
      if (start.amountCents !== total) {
        // The saved prices are out of date: drop them and get fresh ones.
        setQuotes({})
        priceChanged.current = true
        fail('The price changed. Start the sale again.')
        return
      }
      setAttempt({ id: start.paymentIntentId, amountCents: start.amountCents })
      const got = await retrievePaymentIntent(start.clientSecret)
      if (got.error) { fail(got.error.message); return }
      setPhase('waiting')
      const result = await processPaymentIntent({ paymentIntent: got.paymentIntent })
      if (result.error) {
        const problem = classifyTapToPayError(result.error, role)
        fail(problem.kind === 'other' ? (result.error.message || 'The payment was not approved.') : problem.message)
        return
      }
      watch.succeeded()
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setPaid({ id: start.paymentIntentId, amountCents: start.amountCents })
      setPhase('approved')
    } catch (e) {
      const problem = classifyTapToPayError(asTapToPayError(e), role)
      fail(problem.kind === 'other' ? (e instanceof Error && e.message ? e.message : 'Something went wrong. No charge was made.') : problem.message)
    }
  }

  const newSale = () => {
    stopWaiting()
    priceChanged.current = false
    setCustom(false); setCustomAmount(''); setCustomNote('')
    setQty({}); setEmail(''); setPhone(''); setPaid(null); setAttempt(null); setFailure(''); setHint('')
    saleKey.current = Crypto.randomUUID()
    setPhase('cart')
  }
  // A declined or timed-out payment is retried as a fresh sale, so it gets fresh ticket holds and a fresh payment.
  const tryAgain = () => {
    saleKey.current = Crypto.randomUUID()
    setFailure('')
    setPhase('cart')
    // After a price change, staff see the new total before anything is charged.
    if (priceChanged.current) { priceChanged.current = false; return }
    void charge()
  }

  if (!event) return <View style={s.center}>{error ? <Text style={s.muted}>{error}</Text> : <ActivityIndicator color={colors.text} />}</View>

  if (phase === 'preparing') {
    return (
      <View style={s.center}>
        <ActivityIndicator color={colors.text} size="large" />
        <Text style={s.title}>Getting ready…</Text>
        <TapToPayProgress />
        {tapToPay.status !== 'installing' && tapToPay.status !== 'initializing' ? <Text style={s.muted}>Starting the payment</Text> : null}
      </View>
    )
  }
  if (phase === 'waiting') {
    return (
      <View style={s.center}>
        <Text style={s.title}>{attempt ? money(attempt.amountCents) : ''}</Text>
        <Text style={s.body}>Hold the card or phone near the top of this phone.</Text>
      </View>
    )
  }
  if (phase === 'processing') {
    return (
      <View style={s.center}>
        <ActivityIndicator color={colors.text} size="large" />
        <Text style={s.title}>Processing…</Text>
      </View>
    )
  }
  if (phase === 'approved' && paid) {
    return (
      <ScrollView contentContainerStyle={s.resultBox} keyboardShouldPersistTaps="handled">
        <Text style={s.ok}>Paid {money(paid.amountCents)}</Text>
        <Text style={s.muted}>The guest is checked in. A QR ticket is sent if you entered an email.</Text>
        <ReceiptForm paymentIntentId={paid.id} status="approved" initialEmail={email} eventName={eventName} />
        <Pressable style={s.btn} onPress={newSale}><Text style={s.btnText}>New sale</Text></Pressable>
      </ScrollView>
    )
  }
  if (phase === 'failed') {
    return (
      <ScrollView contentContainerStyle={s.resultBox} keyboardShouldPersistTaps="handled">
        <Text style={s.bad}>Payment not completed</Text>
        <Text style={s.body}>{failure || 'The payment was not approved.'}</Text>
        <Text style={s.muted}>No charge was made unless the screen said Paid.</Text>
        <Pressable style={s.btn} onPress={tryAgain}><Text style={s.btnText}>Try again</Text></Pressable>
        {attempt ? <ReceiptForm paymentIntentId={attempt.id} status="declined" initialEmail={email} eventName={eventName} /> : null}
        <Pressable onPress={newSale}><Text style={[s.muted, { textAlign: 'center' }]}>Start a new sale</Text></Pressable>
      </ScrollView>
    )
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        {tiers.length === 0 && !custom ? <Text style={s.muted}>No tickets are on sale for this event.</Text> : null}
        {custom ? null : tiers.map((t) => (
          <View key={t.id} style={s.tier}>
            <View style={{ flex: 1 }}>
              <Text style={s.tierName}>{t.name}</Text>
              <Text style={s.muted}>{doorPriceLabel(t)}</Text>
            </View>
            <View style={s.stepper}>
              <Pressable style={s.step} onPress={() => change(t, -1)}><Text style={s.stepText}>−</Text></Pressable>
              <Text style={s.qty}>{qty[t.id] ?? 0}</Text>
              <Pressable style={s.step} onPress={() => change(t, 1)}><Text style={s.stepText}>+</Text></Pressable>
            </View>
          </View>
        ))}
        <Pressable style={s.tier} onPress={toggleCustom} accessibilityRole="switch" accessibilityState={{ checked: custom }}>
          <Text style={[s.tierName, { flex: 1 }]}>Custom ticket</Text>
          <Text style={s.muted}>{custom ? 'Back to tickets' : 'Enter an amount'}</Text>
        </Pressable>
        {custom ? (
          <>
            <TextInput style={s.input} value={customAmount} onChangeText={(v) => { setHint(''); setCustomAmount(v) }} placeholder="Amount, like 25.00" placeholderTextColor="#666" keyboardType="decimal-pad" autoFocus />
            <TextInput style={s.input} value={customNote} onChangeText={setCustomNote} placeholder="Note (optional)" placeholderTextColor="#666" maxLength={CUSTOM_NOTE_MAX} />
          </>
        ) : null}
        <TextInput style={s.input} value={email} onChangeText={setEmail} editable={!pricing} placeholder="Buyer email (optional)" placeholderTextColor="#666" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
        <TextInput style={s.input} value={phone} onChangeText={setPhone} editable={!pricing} placeholder="Buyer phone (optional)" placeholderTextColor="#666" keyboardType="phone-pad" />
        {!custom && items.length > 0 ? (
          <View style={s.totals}>
            <Row label="Tickets" value={quote ? money(quote.subtotalCents) : '…'} />
            <Row label="Service fee (incl. sales tax)" value={quote ? money(quote.feeCents) : '…'} />
          </View>
        ) : null}
      </ScrollView>
      {/* Always visible: the total and the button stay at the bottom, no scrolling needed. */}
      <View style={s.bar}>
        <View style={s.row}>
          <Text style={s.barLabel}>Total{loading && !priceProblem ? <Text style={s.updating}>  Updating…</Text> : null}</Text>
          <Text style={s.barTotal}>{shownCents !== null ? money(shownCents) : '—'}</Text>
        </View>
        {hint || priceProblem ? <Text style={s.hint}>{hint || priceProblem}</Text> : null}
        <Pressable style={s.btn} onPress={charge} disabled={pricing}>
          <Text style={s.btnText}>{pricing ? 'Getting the price…' : 'Tap to Pay on iPhone'}</Text>
        </Pressable>
      </View>
    </View>
  )
}

/** "Send receipt" for the approved and declined screens. Works even if no email was entered before the tap. */
function ReceiptForm({ paymentIntentId, status, initialEmail, eventName }: {
  paymentIntentId: string
  status: 'approved' | 'declined'
  initialEmail: string
  eventName: string
}) {
  const getToken = useTokenGetter()
  const [to, setTo] = useState(initialEmail)
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [message, setMessage] = useState('')
  const send = async () => {
    if (state === 'sending') return
    setState('sending'); setMessage('')
    try {
      await api.terminalReceipt(getToken, { paymentIntentId, email: to.trim(), status, eventName })
      setState('sent'); setMessage('Receipt sent ✓')
    } catch (e) {
      setState('idle'); setMessage(e instanceof Error ? e.message : 'Could not send the receipt.')
    }
  }
  return (
    <View style={s.receipt}>
      <Text style={s.tierName}>Send receipt</Text>
      <TextInput style={s.input} value={to} onChangeText={(v) => { setTo(v); if (state === 'sent') setState('idle') }} placeholder="Customer email" placeholderTextColor="#666" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <Pressable style={[s.btnGhost, (!to.trim() || state === 'sending') && { opacity: 0.4 }]} disabled={!to.trim() || state === 'sending'} onPress={send}>
        <Text style={s.btnText}>{state === 'sending' ? 'Sending…' : 'Send receipt'}</Text>
      </Pressable>
      {message ? <Text style={s.muted}>{message}</Text> : null}
    </View>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={s.rowText}>{label}</Text>
      <Text style={s.rowText}>{value}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  resultBox: { padding: 24, gap: 14 },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  title: { color: colors.text, fontSize: 32, fontWeight: '900', textAlign: 'center' },
  body: { color: colors.text, fontSize: 18, textAlign: 'center' },
  ok: { color: colors.text, fontSize: 32, fontWeight: '900', textAlign: 'center' },
  bad: { color: colors.text, fontSize: 26, fontWeight: '900', textAlign: 'center' },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.card, padding: 14 },
  tierName: { color: colors.text, fontWeight: '800', fontSize: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  step: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: colors.text, fontSize: 22, fontWeight: '700' },
  qty: { color: colors.text, fontSize: 18, fontWeight: '800', minWidth: 22, textAlign: 'center' },
  input: { height: 46, backgroundColor: colors.surface, borderRadius: radius.button, paddingHorizontal: 14, color: colors.text, fontSize: 15 },
  totals: { backgroundColor: colors.card, borderRadius: radius.card, padding: 14, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowText: { color: colors.text, fontSize: 15 },
  bar: { backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border, padding: 16, gap: 10 },
  barLabel: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  updating: { fontSize: 12, fontWeight: '400' },
  barTotal: { color: colors.text, fontSize: 28, fontWeight: '900' },
  hint: { color: colors.gold, fontSize: 13, textAlign: 'center' },
  receipt: { backgroundColor: colors.card, borderRadius: radius.card, padding: 14, gap: 10 },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 14, paddingHorizontal: 20, alignItems: 'center' },
  btnGhost: { backgroundColor: colors.surface, borderRadius: radius.button, paddingVertical: 14, paddingHorizontal: 20, alignItems: 'center' },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
})
