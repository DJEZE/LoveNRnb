import { Ionicons } from '@expo/vector-icons'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Crypto from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import { api, type DoorTicket } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { loadCache, loadQueue, offlineDecision, saveCache, saveQueue, scanProgress, type QueuedScan } from '@/lib/door-cache'
import { colors, radius } from '@/lib/theme'

const FRAME = { good: '#22c55e', used: '#f59e0b', bad: '#ef4444' }

type Shown = { tone: 'good' | 'used' | 'bad'; title: string; detail?: string }

const REASONS: Record<string, string> = {
  malformed: 'Not a LoveNRnB ticket',
  unknown_key: 'Not a LoveNRnB ticket',
  bad_signature: 'Fake or damaged ticket',
  not_found: 'Ticket not found',
  version_mismatch: 'Old ticket. It was replaced.',
  void: 'Ticket was voided',
  refunded: 'Ticket was refunded',
  transferred: 'Ticket was transferred. Scan the new one.',
  checked_in: 'Already used',
  wrong_event: 'Wrong event',
  scan_closed: 'Scanning is closed',
}

/** Without onOpenSell this is the door staff scanner: no selling, and no ticket counts. */
export function ScanTab({ eventId, active, checkedIn = [], onOpenSell }: { eventId: string; active: boolean; checkedIn?: string[]; onOpenSell?: () => void }) {
  const getToken = useTokenGetter()
  const [permission, requestPermission] = useCameraPermissions()
  const [shown, setShown] = useState<Shown | null>(null)
  const [pending, setPending] = useState(0)
  const [progress, setProgress] = useState<ReturnType<typeof scanProgress> | null>(null)
  const [paused, setPaused] = useState(false)
  const [torch, setTorch] = useState(false)
  const [offline, setOffline] = useState(false)
  const tickets = useRef<DoorTicket[]>([])
  const byHash = useRef(new Map<string, DoorTicket>())
  const queue = useRef<QueuedScan[]>([])
  const busy = useRef(false)
  const last = useRef({ data: '', at: 0 })
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const index = (list: DoorTicket[]) => {
    tickets.current = list
    byHash.current = new Map(list.map((t) => [t.hash, t]))
    setProgress(scanProgress(list))
  }

  // Send queued offline check-ins. Anything the server answers for is removed from the queue.
  const flush = useCallback(async () => {
    if (queue.current.length === 0) return
    try {
      const batch = queue.current.slice(0, 200)
      const { results } = await api.doorSync(getToken, eventId, batch)
      const done = new Set(results.map((r) => r.ticketId))
      queue.current = queue.current.filter((q) => !done.has(q.ticketId))
      await saveQueue(eventId, queue.current)
      setPending(queue.current.length)
      setOffline(false)
    } catch { setOffline(true) }
  }, [eventId, getToken])

  // Download the valid tickets for this event (keeps whatever is already on the phone if offline).
  const refresh = useCallback(async () => {
    try {
      await flush()
      const fresh = await api.doorTickets(getToken, eventId)
      // Keep check-ins that are still waiting to sync marked as used.
      const waiting = new Set(queue.current.map((q) => q.ticketId))
      const merged = fresh.tickets.map((t) => (waiting.has(t.id) ? { ...t, checkedIn: true } : t))
      index(merged)
      await saveCache(eventId, merged)
      setOffline(false)
    } catch { setOffline(true) }
  }, [eventId, flush, getToken])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const [cached, q] = await Promise.all([loadCache(eventId), loadQueue(eventId)])
      if (!alive) return
      queue.current = q
      setPending(q.length)
      if (cached.length) index(cached)
      void refresh()
    })()
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') void refresh() })
    const timer = setInterval(() => { void flush() }, 20000)
    return () => { alive = false; sub.remove(); clearInterval(timer) }
  }, [eventId, refresh, flush])

  // Checked in from the Orders tab: mark them used here too, so they can't be approved again offline.
  useEffect(() => {
    if (checkedIn.length === 0 || tickets.current.length === 0) return
    const ids = new Set(checkedIn)
    for (const t of tickets.current) if (ids.has(t.id)) t.checkedIn = true
    setProgress(scanProgress(tickets.current))
    void saveCache(eventId, tickets.current)
  }, [checkedIn, eventId])

  const show = (next: Shown) => {
    setShown(next)
    if (clearTimer.current) clearTimeout(clearTimer.current)
    clearTimer.current = setTimeout(() => setShown(null), 2500)
    void Haptics.notificationAsync(
      next.tone === 'good' ? Haptics.NotificationFeedbackType.Success
        : next.tone === 'used' ? Haptics.NotificationFeedbackType.Warning
          : Haptics.NotificationFeedbackType.Error,
    )
  }

  const handle = useCallback(async (data: string) => {
    const now = Date.now()
    if (busy.current || (data === last.current.data && now - last.current.at < 3000)) return
    busy.current = true
    last.current = { data, at: now }
    try {
      try {
        const res = await Promise.race([
          api.doorScan(getToken, eventId, data),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000)),
        ])
        setOffline(false)
        if (res.ok) {
          const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, data)
          const t = byHash.current.get(hash)
          if (t) t.checkedIn = true
          setProgress(scanProgress(tickets.current))
          show({ tone: 'good', title: 'VALID', detail: `${res.ticket.name}\n${res.ticket.tier}` })
          void flush()
        } else {
          const base = res.message ?? REASONS[res.reason] ?? 'Not valid'
          const extra = [res.ticketType, res.window ? `Entry window: ${res.window}` : null, res.scanTime ? `Scanned at ${res.scanTime}` : null].filter(Boolean).join('\n')
          const title = res.reason === 'checked_in' ? 'ALREADY USED'
            : res.reason === 'wrong_event' ? 'WRONG EVENT'
              : res.reason === 'entry_expired' ? 'ENTRY WINDOW EXPIRED'
                : res.reason === 'entry_not_open' ? 'NOT YET OPEN'
                  : 'NOT VALID'
          show({ tone: res.reason === 'checked_in' ? 'used' : 'bad', title, detail: extra ? `${base}\n${extra}` : base })
        }
      } catch (e) {
        // A real HTTP answer (401/403) is not "offline". Network failures, timeouts and a 503 (the server couldn't check) are.
        if (e && typeof e === 'object' && 'status' in e && e.status !== 503) {
          const denied = (e as { status: number }).status === 403 && e instanceof Error ? e.message : ''
          show({ tone: 'bad', title: /different event/i.test(denied) ? 'WRONG EVENT' : 'NOT ALLOWED', detail: denied || 'Sign in again as staff.' })
          return
        }
        setOffline(true)
        const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, data)
        const d = offlineDecision(hash, byHash.current)
        if (d.kind === 'needs_online') {
          show({ tone: 'bad', title: 'CONNECTION NEEDED', detail: `${d.ticket.tier} has a timed entry window. Reconnect to check this ticket.` })
        } else if (d.kind === 'invalid') {
          show({ tone: 'bad', title: 'NOT VALID', detail: 'Not a valid ticket for this event (checked offline)' })
        } else if (d.kind === 'used') {
          show({ tone: 'used', title: 'ALREADY USED', detail: `${d.ticket.name}\n${d.ticket.tier}` })
        } else {
          d.ticket.checkedIn = true
          setProgress(scanProgress(tickets.current))
          queue.current = [...queue.current, { ticketId: d.ticket.id, scannedAt: new Date().toISOString() }]
          await saveQueue(eventId, queue.current)
          await saveCache(eventId, tickets.current)
          setPending(queue.current.length)
          show({ tone: 'good', title: 'VALID', detail: `${d.ticket.name}\n${d.ticket.tier}\n(offline, will sync)` })
        }
      }
    } finally {
      busy.current = false
    }
  }, [eventId, flush, getToken])

  const tone = useMemo(() => (shown?.tone === 'good' ? '#14803c' : shown?.tone === 'used' ? '#b45309' : '#b91c1c'), [shown])

  if (!permission) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  if (!permission.granted) {
    return (
      <View style={s.center}>
        <Text style={s.msg}>Allow the camera to scan tickets.</Text>
        <Pressable style={s.btn} onPress={requestPermission}><Text style={s.btnText}>Allow camera</Text></Pressable>
      </View>
    )
  }
  return (
    <View style={{ flex: 1 }}>
      {active && !paused ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => { void handle(data) }}
        />
      ) : null}
      <View style={{ flex: 1 }} pointerEvents="box-none">
        {paused ? (
          <Pressable style={s.center} onPress={() => setPaused(false)} accessibilityRole="button">
            <Ionicons name="play-circle" size={64} color={colors.text} />
            <Text style={s.pausedText}>Scanner paused</Text>
            <Text style={s.muted}>Tap to resume</Text>
          </Pressable>
        ) : <View style={s.finder} pointerEvents="none"><View style={s.frame}><Brackets color="#fff" /></View></View>}
        <View style={s.controls} pointerEvents="box-none">
          <Pressable style={s.pill} onPress={() => { setTorch(false); setPaused(!paused) }} accessibilityRole="button">
            <Ionicons name={paused ? 'play' : 'pause'} size={16} color={colors.text} />
            <Text style={s.pillText}>{paused ? 'Resume scanner' : 'Battery saver'}</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable style={[s.square, torch && s.squareOn, paused && { opacity: 0.4 }]} disabled={paused} onPress={() => setTorch(!torch)} accessibilityRole="button" accessibilityLabel="Flashlight" accessibilityState={{ selected: torch, disabled: paused }}>
              <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={20} color={torch ? colors.bg : colors.text} />
            </Pressable>
            {onOpenSell ? (
              <Pressable style={s.square} onPress={onOpenSell} accessibilityRole="button" accessibilityLabel="Sell tickets">
                <Text style={s.dollar}>$</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        <View style={s.sheet}>
          <View style={s.grabber} />
          {progress && !onOpenSell ? <Text style={s.countText}>{paused ? 'Scanner paused' : 'Ready to scan'}</Text> : progress ? (
            <>
              <View style={s.track}><View style={[s.fill, { width: `${progress.percent}%` }]} /></View>
              <View style={s.counts}>
                <Text style={s.countText}>{`${progress.scannedCount} ${progress.scannedCount === 1 ? 'ticket' : 'tickets'} scanned`}</Text>
                <Text style={s.muted}>{`of ${progress.totalCount} (${progress.leftCount} left)`}</Text>
              </View>
            </>
          ) : <Text style={s.muted}>Loading tickets…</Text>}
          {offline || pending > 0 ? (
            <Text style={s.sync}>{[offline ? 'Offline' : null, pending > 0 ? `${pending} waiting to sync` : null].filter(Boolean).join(' · ')}</Text>
          ) : null}
        </View>
      </View>
      {shown ? (
        <Pressable style={[s.overlay, { backgroundColor: tone }]} onPress={() => setShown(null)}>
          <View style={s.result}>
            <Brackets color={FRAME[shown.tone]} />
            <Text style={s.big}>{shown.title}</Text>
            {shown.detail ? <Text style={s.detail}>{shown.detail}</Text> : null}
          </View>
        </Pressable>
      ) : null}
    </View>
  )
}

/** Four L-shaped corners just outside whatever they are placed in. */
function Brackets({ color }: { color: string }) {
  const edge = { borderColor: color }
  return (
    <View style={s.brackets} pointerEvents="none">
      <View style={[s.corner, edge, { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 18 }]} />
      <View style={[s.corner, edge, { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 18 }]} />
      <View style={[s.corner, edge, { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 18 }]} />
      <View style={[s.corner, edge, { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 18 }]} />
    </View>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  msg: { color: colors.text, textAlign: 'center' },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 14, paddingHorizontal: 24 },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  finder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 212, height: 212 },
  result: { minWidth: 212, minHeight: 212, alignItems: 'center', justifyContent: 'center', gap: 12 },
  brackets: { position: 'absolute', top: -14, left: -14, right: -14, bottom: -14 },
  corner: { position: 'absolute', width: 44, height: 44 },
  pausedText: { color: colors.text, fontSize: 18, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 13 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 12 },
  pill: { height: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: 'rgba(28,28,28,0.9)' },
  pillText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  square: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: radius.button, backgroundColor: 'rgba(28,28,28,0.9)' },
  squareOn: { backgroundColor: colors.text },
  dollar: { color: colors.text, fontSize: 20, fontWeight: '800' },
  sheet: { marginHorizontal: 12, marginBottom: 12, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 16, borderRadius: radius.card, backgroundColor: colors.card },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: '#4a4a4a', marginBottom: 14 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: '#3a3a3a' },
  fill: { height: 8, borderRadius: 4, backgroundColor: '#fff' },
  counts: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 10 },
  countText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  sync: { color: colors.gold, fontSize: 12, marginTop: 8 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  big: { color: '#fff', fontSize: 44, fontWeight: '900', textAlign: 'center' },
  detail: { color: '#fff', fontSize: 20, fontWeight: '700', textAlign: 'center' },
})
