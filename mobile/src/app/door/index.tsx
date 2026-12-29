import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { TapToPaySetup } from '@/components/door/TapToPaySetup'
import { api, formatDate, type DoorEvent } from '@/lib/api'
import { askForNotifications } from '@/lib/tap-to-pay-failure'
import { useTapToPay } from '@/lib/tap-to-pay'
import { useTokenGetter } from '@/lib/auth'
import { StaffCheck } from '@/components/door/StaffCheck'
import { useStaffRoleState } from '@/lib/staff'
import { colors, radius } from '@/lib/theme'

// Step 1 of Door mode: pick tonight's event.
export default function DoorEvents() {
  const getToken = useTokenGetter()
  const staff = useStaffRoleState()
  const { role } = staff
  const tapToPay = useTapToPay()
  const [events, setEvents] = useState<DoorEvent[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (role === 'fan') return
    api.doorEvents(getToken).then(setEvents).catch((e) => { setError(e instanceof Error ? e.message : 'Could not load events.'); setEvents([]) })
  }, [role, getToken])

  // Opening Door mode gets Tap to Pay ready, so Apple's tap sheet opens fast at checkout.
  const { connect } = tapToPay
  useEffect(() => { if (role === 'admin') void connect() }, [role, connect])
  // So a failed sale can reach an admin who left the app. Asked once; selling works either way.
  useEffect(() => { if (role === 'admin') void askForNotifications() }, [role])

  if (staff.loading) return <StaffCheck {...staff} />
  if (role === 'fan') return <View style={s.center}><Text style={s.muted}>Door mode is for LoveNRnB staff.</Text></View>
  if (!events) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      data={events}
      keyExtractor={(e) => e.id}
      contentContainerStyle={{ padding: 20, gap: 12 }}
      ListHeaderComponent={<View style={{ gap: 12 }}><TapToPaySetup /><Text style={s.muted}>Choose the event you are working.</Text></View>}
      ListEmptyComponent={<Text style={s.muted}>{error || (role === 'door_staff' ? 'No event assigned yet.' : 'No upcoming events.')}</Text>}
      renderItem={({ item }) => (
        <Pressable style={s.card} onPress={() => router.push({ pathname: role === 'admin' ? '/door/overview/[eventId]' : '/door/[eventId]', params: { eventId: item.id, slug: item.slug, name: item.name } })}>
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
