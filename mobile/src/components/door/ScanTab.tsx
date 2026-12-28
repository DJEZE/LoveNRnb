import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Crypto from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import { api, type DoorTicket } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { loadCache, loadQueue, offlineDecision, saveCache, saveQueue, type QueuedScan } from '@/lib/door-cache'
import { colors, radius } from '@/lib/theme'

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

export function ScanTab({ eventId, active, checkedIn = [] }: { eventId: string; active: boolean; checkedIn?: string[] }) {
  const getToken = useTokenGetter()
  const [permission, requestPermission] = useCameraPermissions()
  const [shown, setShown] = useState<Shown | null>(null)
  const [pending, setPending] = useState(0)
  const [cacheCount, setCacheCount] = useState<number | null>(null)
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
    setCacheCount(list.length)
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
        // A real HTTP answer (401/403) is not "offline". Only network failures and timeouts are.
        if (e && typeof e === 'object' && 'status' in e) {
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
      {active ? (
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => { void handle(data) }}
        />
      ) : null}
      <View style={s.status}>
        <Text style={s.statusText}>
          {cacheCount === null ? 'Loading tickets…' : `${cacheCount} tickets saved on this phone`}
          {pending > 0 ? ` · ${pending} waiting to sync` : ''}
          {offline ? ' · offline' : ''}
        </Text>
      </View>
      {shown ? (
        <Pressable style={[s.overlay, { backgroundColor: tone }]} onPress={() => setShown(null)}>
          <Text style={s.big}>{shown.title}</Text>
          {shown.detail ? <Text style={s.detail}>{shown.detail}</Text> : null}
        </Pressable>
      ) : null}
    </View>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  msg: { color: colors.text, textAlign: 'center' },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 14, paddingHorizontal: 24 },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  status: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: radius.button, padding: 10 },
  statusText: { color: colors.text, fontSize: 12, textAlign: 'center' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  big: { color: '#fff', fontSize: 44, fontWeight: '900', textAlign: 'center' },
  detail: { color: '#fff', fontSize: 20, fontWeight: '700', textAlign: 'center' },
})
