import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { api, formatDate, type DoorEvent } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { useStaffRole } from '@/lib/staff'
import { colors, radius } from '@/lib/theme'

// Admins only: pick an event to see its Event Overview, or open the full admin portal on the website.
export default function AdminPortal() {
  const getToken = useTokenGetter()
  const role = useStaffRole()
  const [events, setEvents] = useState<DoorEvent[] | null>(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [opening, setOpening] = useState(false)

  const load = useCallback(async () => {
    try {
      setEvents(await api.doorEvents(getToken))
      setError('')
    } catch (e) {
      setError(e instanceof Error && 'status' in e ? e.message : 'Could not load events. Check your connection.')
      setEvents((cur) => cur ?? [])
    }
  }, [getToken])
  useEffect(() => { if (role === 'admin') void load() }, [role, load])

  // One-time link (60 seconds) that signs the in-app browser into the website admin.
  const openWebsite = async () => {
    if (opening) return
    setOpening(true)
    try {
      const { url } = await api.adminHandoff(getToken)
      await WebBrowser.openBrowserAsync(url)
    } catch {
      Alert.alert('Admin portal', 'Could not open the admin portal. Try again.')
    } finally {
      setOpening(false)
    }
  }

  if (role === 'door_staff') return <View style={s.center}><Text style={s.muted}>The admin portal is for admins.</Text></View>
  if (!events) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      data={events}
      keyExtractor={(e) => e.id}
      contentContainerStyle={{ padding: 20, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.text} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Pressable style={s.card} onPress={openWebsite} disabled={opening} accessibilityRole="button">
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.name}>{opening ? 'Opening…' : 'Full admin portal'}</Text>
              <Text style={s.muted}>Create events, past events, customers and more</Text>
            </View>
            <Ionicons name="open-outline" size={18} color={colors.muted} />
          </Pressable>
          <Text style={s.heading}>Upcoming events</Text>
          {error && events.length > 0 ? <Text style={s.muted}>{error}</Text> : null}
        </View>
      }
      ListEmptyComponent={<Text style={s.muted}>{error || 'No upcoming events.'}</Text>}
      renderItem={({ item }) => (
        <Pressable style={s.card} onPress={() => router.push({ pathname: '/door/overview/[eventId]', params: { eventId: item.id } })} accessibilityRole="button">
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.name}>{item.name}</Text>
            <Text style={s.muted}>{formatDate(item.startsAt)}{item.city ? ` · ${item.city}` : ''}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      )}
    />
  )
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.card, padding: 16 },
  heading: { color: colors.text, fontWeight: '800', fontSize: 20, marginTop: 8 },
  name: { color: colors.text, fontWeight: '800', fontSize: 18 },
  muted: { color: colors.muted, fontSize: 13 },
})
