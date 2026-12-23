import { useAuth } from '@clerk/clerk-expo'
import { File, Paths } from 'expo-file-system'
import * as WebBrowser from 'expo-web-browser'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AddToWalletButton, addPass, canAddPasses, hasPass, viewPass, walletAvailable } from '../../../modules/lovenrnb-wallet/src'
import { SignedOut } from '@/components/SignedOut'
import { ApiError, api, formatDate, formatTime, type OwnedTicket } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { loadTickets, saveTickets } from '@/lib/offline'
import { colors, radius } from '@/lib/theme'

export default function Tickets() {
  const { isSignedIn, isLoaded } = useAuth()
  const getToken = useTokenGetter()
  const [tickets, setTickets] = useState<OwnedTicket[]>([])
  const [loading, setLoading] = useState(true)
  const [offline, setOffline] = useState(false)
  const [authProblem, setAuthProblem] = useState(false)
  const [emails, setEmails] = useState<string[]>([])

  const load = useCallback(async () => {
    try {
      let res
      try {
        res = await api.tickets(getToken)
      } catch (e) {
        // A stale cached token can cause a 401. Retry once with a freshly minted token.
        if (e instanceof ApiError && e.status === 401) res = await api.tickets(getToken, true)
        else throw e
      }
      const fresh = res.tickets
      setEmails(res.emails ?? [])
      setTickets(fresh)
      setOffline(false)
      setAuthProblem(false)
      await saveTickets(fresh)
    } catch (e) {
      // A 401 is a sign-in problem, not "offline": say so instead of silently showing old tickets.
      setAuthProblem(e instanceof ApiError && e.status === 401)
      setTickets(await loadTickets())
      setOffline(!(e instanceof ApiError && e.status === 401))
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => { if (isSignedIn) void load(); else if (isLoaded) setLoading(false) }, [isSignedIn, isLoaded, load])

  if (!isLoaded || loading) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  if (!isSignedIn) return <SafeAreaView style={s.root}><SignedOut message="Sign in to see your tickets." /></SafeAreaView>

  const now = Date.now()
  const upcoming = tickets.filter((t) => !t.eventDate || new Date(t.eventDate).getTime() > now - 12 * 3600 * 1000)
  const past = tickets.filter((t) => !upcoming.includes(t))

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <Text style={s.title}>My Tickets</Text>
      {offline && <Text style={s.offline}>Offline — showing saved tickets</Text>}
      {authProblem && <Text style={s.offline}>Your session expired. Sign out and sign in again to refresh your tickets.</Text>}
      <FlatList
        data={[...upcoming, ...past]}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 20, gap: 16 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.text} />}
        ListEmptyComponent={
          <View>
            <Text style={s.empty}>No tickets yet.</Text>
            {!offline && !authProblem && emails.length > 0 ? (
              <Text style={s.emptyHelp}>
                Signed in as {emails.join(', ')}.{'\n'}Tickets are tied to the email you bought with. Sign in with that email or add it under Profile.
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => <TicketCard t={item} past={past.includes(item)} />}
      />
    </SafeAreaView>
  )
}

const passCache = new Map<string, string>()

/** Downloads the .pkpass (the URL carries the ticket's signed token) and returns it as base64. */
async function fetchPass(url: string, id: string): Promise<string> {
  const hit = passCache.get(id)
  if (hit) return hit
  const file = await File.downloadFileAsync(url, new File(Paths.cache, `ticket-${id}.pkpass`), { idempotent: true })
  const b64 = await file.base64()
  passCache.set(id, b64)
  return b64
}

/** Apple's own add-pass screen. Fallback (only if the native module is missing or fails): in-app browser. */
function WalletAction({ url, id }: { url: string; id: string }) {
  const [state, setState] = useState<'checking' | 'add' | 'in-wallet' | 'added' | 'fallback'>('checking')
  useEffect(() => {
    let alive = true
    ;(async () => {
      if (!walletAvailable) return alive && setState('fallback')
      if (!canAddPasses()) return alive && setState('fallback')
      try {
        const b64 = await fetchPass(url, id)
        const has = await hasPass(b64)
        if (alive) setState(has ? 'in-wallet' : 'add')
      } catch (e) {
        console.warn('[wallet] could not prepare pass', e instanceof Error ? e.message : e)
        if (alive) setState('fallback')
      }
    })()
    return () => { alive = false }
  }, [url, id])

  const openFallback = () => WebBrowser.openBrowserAsync(url)
  const add = async () => {
    try {
      const result = await addPass(await fetchPass(url, id))
      if (result === 'added') setState('added')
    } catch (e) {
      console.warn('[wallet] add failed', e instanceof Error ? e.message : e)
      openFallback()
    }
  }
  const view = async () => {
    try { if (!(await viewPass(await fetchPass(url, id)))) openFallback() } catch { openFallback() }
  }

  if (state === 'checking') return <ActivityIndicator color={colors.muted} style={{ marginTop: 10 }} />
  if (state === 'added') return <Text style={s.walletDone}>Added to Wallet.</Text>
  if (state === 'in-wallet') {
    return (
      <Pressable style={s.wallet} onPress={view} accessibilityRole="button">
        <Text style={s.walletText}>View in Wallet</Text>
      </Pressable>
    )
  }
  if (state === 'add') return <AddToWalletButton style={s.walletNative} onPress={add} />
  return (
    <Pressable style={s.wallet} onPress={openFallback} accessibilityRole="button">
      <Text style={s.walletText}>Add to Apple Wallet</Text>
    </Pressable>
  )
}

function TicketCard({ t, past }: { t: OwnedTicket; past: boolean }) {
  return (
    <View style={[s.card, past && { opacity: 0.55 }]}>
      <Text style={s.event}>{t.eventName}</Text>
      {t.hostedBy ? <Text style={s.tier}>{t.hostedBy}</Text> : null}
      {t.venueLabel ? <Text style={s.tier}>{t.venueLabel}</Text> : null}
      <Text style={s.tier}>{t.ticketTypeName} · admits {t.admits}</Text>
      {t.quantity && t.quantity > 1 ? <Text style={s.meta}>Ticket {t.position} of {t.quantity}</Text> : <Text style={s.meta}>Quantity 1</Text>}
      {t.eventDate && <Text style={s.meta}>{formatDate(t.eventDate)} · {formatTime(t.eventDate)}</Text>}
      {t.signedToken && !t.checkedIn ? (
        <View style={s.qr}><QRCode value={t.signedToken} size={220} backgroundColor="#fff" color="#000" /></View>
      ) : (
        <Text style={s.used}>{t.checkedIn ? 'Checked in' : 'Ticket unavailable'}</Text>
      )}
      <Text style={s.meta}>Order {t.orderPublicNumber}</Text>
      {Platform.OS === 'ios' && t.applePassUrl && !t.checkedIn && (
        <WalletAction url={t.applePassUrl} id={t.id} />
      )}
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', paddingHorizontal: 20, paddingTop: 8 },
  offline: { color: colors.gold, paddingHorizontal: 20, marginTop: 6 },
  emptyHelp: { color: colors.muted, textAlign: 'center', marginTop: 12, lineHeight: 20, paddingHorizontal: 12 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 18, gap: 6, alignItems: 'center' },
  event: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  tier: { color: colors.gold, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 13 },
  qr: { backgroundColor: '#fff', padding: 14, borderRadius: 12, marginVertical: 12 },
  used: { color: colors.muted, marginVertical: 24 },
  walletNative: { width: 220, height: 48, marginTop: 10 },
  walletDone: { color: colors.gold, fontWeight: '700', marginTop: 12 },
  wallet: { marginTop: 10, backgroundColor: '#fff', borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 20 },
  walletText: { color: '#000', fontWeight: '700' },
})
