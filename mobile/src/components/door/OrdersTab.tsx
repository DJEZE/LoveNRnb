import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, type DoorOrder } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { orderStatus, orderTime, shortWhen, visibleOrders, type OrdersSort, type OrdersView } from '@/lib/door-orders'
import { colors, radius } from '@/lib/theme'

const GREEN = '#22c55e'
const YELLOW = '#eab308'

/** Find a guest by name, see what has been scanned, and check them in without a QR code. */
export function OrdersTab({ eventId, onCheckedIn }: { eventId: string; onCheckedIn: (ticketIds: string[]) => void }) {
  const getToken = useTokenGetter()
  const [orders, setOrders] = useState<DoorOrder[] | null>(null)
  const [timeZone, setTimeZone] = useState<string | undefined>()
  const [view, setView] = useState<OrdersView>('scanned')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<OrdersSort>('recent')
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const fresh = await api.doorOrders(getToken, eventId)
      setOrders(fresh.orders)
      setTimeZone(fresh.timeZone)
      setError('')
    } catch (e) {
      setError(e instanceof Error && 'status' in e ? e.message : 'Could not load orders. Check your connection and pull to refresh.')
      setOrders((cur) => cur ?? [])
    }
  }, [eventId, getToken])
  useEffect(() => { void load() }, [load])

  const shown = useMemo(() => visibleOrders(orders ?? [], view, query, sort), [orders, view, query, sort])
  const open = orders?.find((o) => o.orderId === openId) ?? null
  const left = open ? open.ticketCount - open.scannedCount : 0

  const checkIn = async (body: { ticketId: string } | { orderId: string }) => {
    if (busy) return
    setBusy('ticketId' in body ? body.ticketId : body.orderId)
    setNotice('')
    try {
      const res = await api.doorOrderCheckIn(getToken, eventId, body)
      setOrders((cur) => (cur ?? []).map((o) => (o.orderId === res.order.orderId ? res.order : o)))
      setNotice(res.message ?? '')
      onCheckedIn(res.order.tickets.filter((t) => t.checkedIn).map((t) => t.id))
    } catch (e) {
      setNotice(e instanceof Error && 'status' in e ? e.message : 'No connection. Nothing was checked in.')
    } finally {
      setBusy(null)
    }
  }

  if (!orders) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  return (
    <View style={{ flex: 1 }}>
      <View style={s.seg}>
        {(['scanned', 'not_scanned'] as const).map((v) => (
          <Pressable key={v} style={[s.segBtn, view === v && s.segOn]} onPress={() => setView(v)} accessibilityRole="button" accessibilityState={{ selected: view === v }}>
            <Text style={[s.segText, view === v && { color: colors.text }]}>{v === 'scanned' ? 'Scanned' : 'Not scanned'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.searchRow}>
        <View style={s.search}>
          <Ionicons name="search" size={16} color={colors.muted} />
          <TextInput style={s.searchInput} value={query} onChangeText={setQuery} placeholder="Search name, email, or order #" placeholderTextColor="#666" autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" />
        </View>
        <Pressable style={s.sort} onPress={() => setSort((cur) => (cur === 'recent' ? 'name' : 'recent'))} accessibilityRole="button" accessibilityLabel={sort === 'recent' ? 'Sorted by newest. Sort by name.' : 'Sorted by name. Sort by newest.'}>
          <Ionicons name="swap-vertical" size={20} color={sort === 'name' ? colors.gold : colors.text} />
        </Pressable>
      </View>
      <FlatList
        data={shown}
        keyExtractor={(o) => o.orderId}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.text} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}
        ListHeaderComponent={error && orders.length > 0 ? <Text style={[s.muted, s.empty]}>{error}</Text> : undefined}
        ListEmptyComponent={<Text style={[s.muted, s.empty]}>{(orders.length === 0 && error) || (orders.length === 0 ? 'No orders for this event yet.' : query.trim() ? 'No orders match your search.' : view === 'scanned' ? 'No tickets scanned yet.' : 'Every order has been scanned.')}</Text>}
        renderItem={({ item, index }) => (
          <Pressable
            style={[s.row, index === 0 && s.first, index === shown.length - 1 && s.last, index > 0 && s.divider]}
            onPress={() => { setNotice(''); setOpenId(item.orderId) }}
            accessibilityRole="button"
          >
            <BuyerPhoto url={item.avatarUrl} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.name} numberOfLines={1}>{item.buyerName}</Text>
              <Text style={s.muted} numberOfLines={1}>{`#${item.orderNumber} · ${shortWhen(orderTime(item), timeZone)}`}</Text>
              <Text style={s.muted}>{`${item.ticketCount} ${item.ticketCount === 1 ? 'ticket' : 'tickets'}`}</Text>
            </View>
            <StatusIcon order={item} />
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Pressable>
        )}
      />

      <Modal visible={!!open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpenId(null)}>
        {open ? (
          <SafeAreaView style={s.sheet}>
            <View style={s.head}>
              <Text style={s.title} numberOfLines={2}>{open.buyerName}</Text>
              <Pressable onPress={() => setOpenId(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close"><Ionicons name="close" size={26} color={colors.text} /></Pressable>
            </View>
            <Text style={s.muted}>{open.buyerEmail ?? 'No email'}</Text>
            <Text style={[s.muted, { marginTop: 2 }]}>{`Order #${open.orderNumber}`}</Text>
            <ScrollView contentContainerStyle={{ paddingVertical: 16 }}>
              <View style={s.card}>
                {open.tickets.map((t, i) => (
                  <View key={t.id} style={[s.ticket, i > 0 && s.divider]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.name}>{t.tier}</Text>
                      {t.ownerName !== open.buyerName ? <Text style={s.muted}>{t.ownerName}</Text> : null}
                      <Text style={[s.muted, t.checkedIn && { color: GREEN }]}>{t.checkedIn ? `Scanned${t.checkedInAt ? ` ${shortWhen(t.checkedInAt, timeZone)}` : ''}` : 'Not scanned'}</Text>
                    </View>
                    {t.checkedIn ? <Ionicons name="checkmark-circle" size={24} color={GREEN} /> : (
                      <Pressable style={[s.btn, busy !== null && { opacity: 0.5 }]} disabled={busy !== null} onPress={() => checkIn({ ticketId: t.id })} accessibilityRole="button">
                        <Text style={s.btnText}>{busy === t.id ? 'Checking in…' : 'Check in'}</Text>
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
              {notice ? <Text style={s.notice}>{notice}</Text> : null}
              {left > 1 ? (
                <Pressable style={[s.btnAll, busy !== null && { opacity: 0.5 }]} disabled={busy !== null} onPress={() => checkIn({ orderId: open.orderId })} accessibilityRole="button">
                  <Text style={s.btnAllText}>{busy === open.orderId ? 'Checking in…' : `Check in all ${left}`}</Text>
                </Pressable>
              ) : null}
            </ScrollView>
          </SafeAreaView>
        ) : null}
      </Modal>
    </View>
  )
}

function BuyerPhoto({ url }: { url: string | null }) {
  if (url) return <Image source={{ uri: url }} style={s.photo} contentFit="cover" transition={150} />
  return <View style={[s.photo, s.noPhoto]}><Ionicons name="person" size={20} color={colors.muted} /></View>
}

function StatusIcon({ order }: { order: DoorOrder }) {
  const status = orderStatus(order)
  if (status === 'all') return <Ionicons name="checkmark-circle" size={22} color={GREEN} accessibilityLabel="All tickets scanned" />
  if (status === 'some') return <Ionicons name="contrast" size={22} color={YELLOW} accessibilityLabel={`${order.scannedCount} of ${order.ticketCount} scanned`} />
  return null
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, marginHorizontal: 16, marginBottom: 12, padding: 4 },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: radius.pill, alignItems: 'center' },
  segOn: { backgroundColor: colors.border },
  segText: { color: colors.muted, fontWeight: '700' },
  searchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  search: { flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: radius.button, paddingHorizontal: 14 },
  searchInput: { flex: 1, minWidth: 0, height: 46, color: colors.text, fontSize: 15 },
  sort: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderRadius: radius.button },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, paddingVertical: 12, paddingHorizontal: 14 },
  first: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#3a3a3a' },
  photo: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.border },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontWeight: '800', fontSize: 16 },
  muted: { color: colors.muted, fontSize: 13 },
  empty: { textAlign: 'center', paddingVertical: 24 },
  sheet: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 16, paddingBottom: 6 },
  title: { flex: 1, color: colors.text, fontSize: 22, fontWeight: '800' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, paddingHorizontal: 16 },
  ticket: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 10, paddingHorizontal: 16 },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 14 },
  btnAll: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 14, alignItems: 'center', marginTop: 16 },
  btnAllText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  notice: { color: colors.gold, fontSize: 14, textAlign: 'center', marginTop: 14 },
})
