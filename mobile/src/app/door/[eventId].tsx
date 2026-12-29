import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { OrdersTab } from '@/components/door/OrdersTab'
import { ScanTab } from '@/components/door/ScanTab'
import { SellTab } from '@/components/door/SellTab'
import { markCachedCheckedIn } from '@/lib/door-cache'
import { useTapToPay } from '@/lib/tap-to-pay'
import { StaffCheck } from '@/components/door/StaffCheck'
import { useStaffRoleState } from '@/lib/staff'
import { colors, radius } from '@/lib/theme'

// Step 2 of Door mode. Admins get Scan, Orders and Sell tabs. Door staff get the scanner and nothing else.
export default function DoorEvent() {
  const { eventId, slug, name, tab: startTab } = useLocalSearchParams<{ eventId: string; slug: string; name: string; tab?: string }>()
  const staff = useStaffRoleState()
  const { role } = staff
  const { connect } = useTapToPay()
  // Opened from Orders on the Event Overview: just the orders, with no scanner or selling.
  const ordersOnly = startTab === 'orders'
  useEffect(() => { if (role === 'admin' && !ordersOnly) void connect() }, [role, connect, ordersOnly])
  const [tab, setTab] = useState<'scan' | 'orders' | 'sell'>('scan')
  // Tickets checked in by name, so the scanner on this phone knows they are used even with no signal.
  const [checkedIn, setCheckedIn] = useState<string[]>([])
  if (staff.loading) return <StaffCheck {...staff} />
  if (role === 'fan') return <View style={s.center}><Text style={s.muted}>Door mode is for LoveNRnB staff.</Text></View>
  if (role !== 'admin') {
    return (
      <SafeAreaView style={s.root} edges={['bottom']}>
        <Text style={[s.event, { paddingBottom: 14 }]} numberOfLines={1}>{name}</Text>
        <ScanTab eventId={eventId} active />
      </SafeAreaView>
    )
  }
  if (ordersOnly) {
    return (
      <SafeAreaView style={s.root} edges={['bottom']}>
        <Stack.Screen options={{ title: 'Orders' }} />
        <Text style={[s.event, { paddingBottom: 14 }]} numberOfLines={1}>{name}</Text>
        <OrdersTab eventId={eventId} onCheckedIn={(ids) => { void markCachedCheckedIn(eventId, ids) }} />
      </SafeAreaView>
    )
  }
  return (
    <SafeAreaView style={s.root} edges={['bottom']}>
      <Text style={s.event} numberOfLines={1}>{name}</Text>
      <View style={s.seg}>
        {(['scan', 'orders', 'sell'] as const).map((t) => (
          <Pressable key={t} style={[s.segBtn, tab === t && s.segOn]} onPress={() => setTab(t)}>
            <Text style={[s.segText, tab === t && { color: colors.text }]}>{t === 'scan' ? 'Scan' : t === 'orders' ? 'Orders' : 'Sell'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        {/* Scan stays mounted so the camera, cache and offline queue keep running while selling. */}
        <View style={[{ flex: 1 }, tab !== 'scan' && { display: 'none' }]}><ScanTab eventId={eventId} active={tab === 'scan'} checkedIn={checkedIn} onOpenSell={() => setTab('sell')} /></View>
        {tab === 'orders' ? <OrdersTab eventId={eventId} onCheckedIn={(ids) => setCheckedIn((cur) => [...cur, ...ids])} /> : null}
        {tab === 'sell' ? <SellTab eventId={eventId} slug={slug} eventName={name} /> : null}
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { color: colors.muted, fontSize: 13 },
  event: { color: colors.text, fontWeight: '800', fontSize: 18, paddingHorizontal: 20, paddingTop: 8 },
  seg: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, margin: 16, padding: 4 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: 'center' },
  segOn: { backgroundColor: colors.red },
  segText: { color: colors.muted, fontWeight: '800' },
})
