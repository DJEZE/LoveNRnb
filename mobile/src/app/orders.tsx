import { useAuth } from '@clerk/clerk-expo'
import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native'
import { SignedOut } from '@/components/SignedOut'
import { api, formatDate, money, type OrderSummary } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { colors, radius } from '@/lib/theme'

export default function Orders() {
  const { isSignedIn, isLoaded } = useAuth()
  const getToken = useTokenGetter()
  const [orders, setOrders] = useState<OrderSummary[] | null>(null)

  useEffect(() => {
    if (isSignedIn) api.orders(getToken).then(setOrders).catch(() => setOrders([]))
  }, [isSignedIn, getToken])

  if (!isLoaded) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  if (!isSignedIn) return <SignedOut message="Sign in to see your orders." />
  if (!orders) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      data={orders}
      keyExtractor={(o) => o.id}
      contentContainerStyle={{ padding: 20, gap: 12 }}
      ListEmptyComponent={<Text style={s.muted}>No orders yet.</Text>}
      renderItem={({ item }) => (
        <View style={s.card}>
          <Text style={s.name}>{item.event.name}</Text>
          <Text style={s.date}>{formatDate(item.event.startsAt)} · {item.event.venue.name}</Text>
          {item.items.map((i, idx) => <Text key={idx} style={s.muted}>{i.quantity} × {i.ticketType.name}</Text>)}
          <View style={s.row}>
            <Text style={s.muted}>{item.status}</Text>
            {typeof item.totalCents === 'number' && <Text style={s.total}>{money(item.totalCents)}</Text>}
          </View>
        </View>
      )}
    />
  )
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 4 },
  name: { color: colors.text, fontSize: 17, fontWeight: '800' },
  date: { color: colors.gold, marginBottom: 4 },
  muted: { color: colors.muted, textAlign: 'left' },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  total: { color: colors.text, fontWeight: '700' },
})
