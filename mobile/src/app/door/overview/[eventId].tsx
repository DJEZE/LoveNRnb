import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SalesChart } from '@/components/door/SalesChart'
import { api, type EventOverview } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { StaffCheck } from '@/components/door/StaffCheck'
import { useStaffRoleState } from '@/lib/staff'
import { colors, radius } from '@/lib/theme'

const money = (cents: number) => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Admins land here from the Admin portal and from Door mode. Door staff go straight to the scanner, and the server refuses them this data.
export default function EventOverviewScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>()
  const staff = useStaffRoleState()
  const { role } = staff
  const getToken = useTokenGetter()
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [data, setData] = useState<EventOverview | null>(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [saving, setSaving] = useState(false)
  const opening = useRef(false)

  const load = useCallback(async () => {
    try {
      setData(await api.eventOverview(getToken, eventId))
      setError('')
    } catch (e) {
      setError(e instanceof Error && 'status' in e ? e.message : 'Could not load the latest numbers. Check your connection.')
    }
  }, [eventId, getToken])
  // Also runs on the way back from scanning or selling, so the numbers are current.
  useFocusEffect(useCallback(() => { if (role === 'admin') void load() }, [role, load]))

  const openAdmin = async (path: string) => {
    if (opening.current) return
    opening.current = true
    try {
      const { url } = await api.adminHandoff(getToken, path)
      await WebBrowser.openBrowserAsync(url)
      void load()
    } catch {
      Alert.alert('Admin portal', 'Could not open the admin portal. Try again.')
    } finally {
      opening.current = false
    }
  }
  const setPayments = async (on: boolean) => {
    if (!data || saving) return
    const put = (value: boolean) => setData((cur) => cur && { ...cur, event: { ...cur.event, inPersonPaymentsEnabled: value } })
    setSaving(true)
    put(on)
    try {
      put((await api.setInPersonPayments(getToken, eventId, on)).inPersonPaymentsEnabled)
    } catch {
      put(!on)
      Alert.alert('In-person payments', 'Could not save that. Try again.')
    } finally {
      setSaving(false)
    }
  }

  if (staff.loading) return <StaffCheck {...staff} />
  if (role !== 'admin') return <View style={s.center}><Text style={s.muted}>Event Overview is for admins.</Text></View>
  if (!data) return <View style={s.center}>{error ? <><Text style={s.muted}>{error}</Text><Pressable style={s.retry} onPress={() => { setError(''); void load() }} accessibilityRole="button"><Text style={s.rowText}>Try again</Text></Pressable></> : <ActivityIndicator color={colors.text} />}</View>

  const { event, kpis, daily, scans } = data
  const door = (tab: 'scan' | 'orders') => router.push({ pathname: '/door/[eventId]', params: { eventId, slug: event.slug, name: event.name, tab } })
  const percent = scans.totalAdmissions ? (scans.scannedCount / scans.totalAdmissions) * 100 : 0
  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => { void Share.share({ message: event.url }) }} hitSlop={12} accessibilityRole="button" accessibilityLabel="Share event">
              <Ionicons name="share-outline" size={22} color={colors.text} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: insets.bottom + 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.text} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}
      >
        {error ? <Text style={s.muted}>{error}</Text> : null}
        <View style={s.summary}>
          <Image source={event.coverImage ? { uri: event.coverImage } : undefined} style={s.flyer} contentFit="cover" transition={150} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.title} numberOfLines={3}>{event.name}</Text>
            <Text style={s.muted}>{event.when}</Text>
          </View>
        </View>

        <View style={{ gap: 14 }}>
          <View style={s.kpis}>
            <Kpi label="Net Revenue" value={money(kpis.ticketRevenueCents)} wide />
            <Kpi label="Tickets Sold" value={kpis.ticketsSold.toLocaleString('en-US')} />
            <Kpi label="Page Visits" value={kpis.pageVisits.toLocaleString('en-US')} />
          </View>
          <View style={s.money}>
            <MoneyLine label="Ticketing Fees" cents={kpis.ticketingFeesCents} />
            {kpis.taxCents !== 0 ? <MoneyLine label="Tax" cents={kpis.taxCents} /> : null}
            <MoneyLine label="Gross Collected" cents={kpis.grossCollectedCents} />
          </View>
        </View>

        <View style={{ gap: 4 }}>
          <Text style={s.muted}>Tickets sold, last 7 days</Text>
          <SalesChart days={daily} width={width - 40} />
        </View>

        <View>
          <View style={s.track}><View style={[s.fill, { width: `${percent}%` }]} /></View>
          <View style={s.counts}>
            <Text style={s.countText}>{`${scans.scannedCount} ${scans.scannedCount === 1 ? 'ticket' : 'tickets'} scanned`}</Text>
            <Text style={s.muted}>{`of ${scans.totalAdmissions} (${scans.leftCount} left)`}</Text>
          </View>
        </View>

        <View style={s.menu}>
          <Row icon="qr-code-outline" label="Scan tickets" onPress={() => door('scan')} first />
          <Row icon="receipt-outline" label="Orders" onPress={() => door('orders')} />
          <View style={[s.row, s.divider]}>
            <Ionicons name="card-outline" size={20} color={colors.text} />
            <Text style={s.rowText}>Enable in-person payments</Text>
            <Switch style={{ alignSelf: 'center' }} value={event.inPersonPaymentsEnabled} onValueChange={setPayments} disabled={saving} trackColor={{ true: '#22c55e', false: '#3a3a3a' }} accessibilityLabel="Enable in-person payments" />
          </View>
          <Row icon="eye-outline" label="View event page" onPress={() => router.push({ pathname: '/event/[slug]', params: { slug: event.slug } })} />
          <Row icon="create-outline" label="Edit event page" onPress={() => openAdmin(`/admin/events/${event.id}`)} />
          <Row icon="link-outline" label="Tracking links" onPress={() => openAdmin(`/admin/events/${event.id}?tab=analytics`)} />
          <Row icon="people-outline" label="Ticket scanners" onPress={() => openAdmin(`/admin/door-staff?event=${event.id}`)} />
        </View>
      </ScrollView>
    </>
  )
}

function Kpi({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={{ flex: wide ? 1.5 : 1, gap: 2 }}>
      <Text style={s.kpiValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={s.muted}>{label}</Text>
    </View>
  )
}

function MoneyLine({ label, cents }: { label: string; cents: number }) {
  return (
    <View style={s.moneyLine}>
      <Text style={s.muted}>{label}</Text>
      <Text style={s.moneyValue}>{money(cents)}</Text>
    </View>
  )
}

function Row({ icon, label, onPress, first }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; first?: boolean }) {
  return (
    <Pressable style={[s.row, !first && s.divider]} onPress={onPress} accessibilityRole="button">
      <Ionicons name={icon} size={20} color={colors.text} />
      <Text style={s.rowText}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  retry: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 20 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flyer: { width: 76, height: 76, borderRadius: radius.button, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 13 },
  kpis: { flexDirection: 'row', gap: 12 },
  kpiValue: { color: colors.text, fontSize: 22, fontWeight: '800' },
  money: { backgroundColor: colors.card, borderRadius: radius.button, paddingHorizontal: 14, paddingVertical: 10, gap: 6 },
  moneyLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  moneyValue: { color: colors.text, fontSize: 14, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: '#3a3a3a' },
  fill: { height: 8, borderRadius: 4, backgroundColor: '#fff' },
  counts: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 10 },
  countText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  menu: { backgroundColor: colors.card, borderRadius: radius.card, paddingHorizontal: 16 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#3a3a3a' },
  rowText: { color: colors.text, fontSize: 16, flexShrink: 1, flexGrow: 1 },
})
