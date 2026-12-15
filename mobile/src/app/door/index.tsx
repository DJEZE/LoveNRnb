import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { api, formatDate, type DoorEvent } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { useStaffRole } from '@/lib/staff'
import { colors, radius } from '@/lib/theme'

// Step 1 of Door mode: pick tonight's event.
export default function DoorEvents() {
  const getToken = useTokenGetter()
  const role = useStaffRole()
  const [events, setEvents] = useState<DoorEvent[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (role === 'fan') return
    api.doorEvents(getToken).then(setEvents).catch((e) => { setError(e instanceof Error ? e.message : 'Could not load events.'); setEvents([]) })
  }, [role, getToken])

  if (role === 'fan') return <View style={s.center}><Text style={s.muted}>Door mode is for LoveNRnB staff.</Text></View>
  if (!events) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      data={events}
      keyExtractor={(e) => e.id}
      contentContainerStyle={{ padding: 20, gap: 12 }}
      ListHeaderComponent={<Text style={s.muted}>Choose the event you are working.</Text>}
      ListEmptyComponent={<Text style={s.muted}>{error || 'No upcoming events.'}</Text>}
      renderItem={({ item }) => (
        <Pressable style={s.card} onPress={() => router.push({ pathname: '/door/[eventId]', params: { eventId: item.id, slug: item.slug, name: item.name } })}>
          <Text style={s.name}>{item.name}</Text>
          <Text style={s.muted}>{formatDate(item.startsAt)}{item.city ? ` · ${item.city}` : ''}</Text>
        </Pressable>
      )}
    />
  )
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 4 },
  name: { color: colors.text, fontWeight: '800', fontSize: 18 },
  muted: { color: colors.muted, fontSize: 13 },
})
