import { useMemo, useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CityPicker } from '@/components/CityPicker'
import { EventCard } from '@/components/EventCard'
import { useEvents } from '@/lib/events'
import { colors, radius } from '@/lib/theme'

export default function Explore() {
  const { cityEvents, refresh } = useEvents()
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return needle ? cityEvents.filter((e) => `${e.name} ${e.venue.name} ${e.venue.city}`.toLowerCase().includes(needle)) : cityEvents
  }, [cityEvents, q])

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.head}>
        <CityPicker />
        <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Search events, venues" placeholderTextColor={colors.muted} autoCorrect={false} />
      </View>
      <FlatList
        data={list}
        keyExtractor={(e) => e.slug}
        contentContainerStyle={{ padding: 20 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={colors.text} />}
        renderItem={({ item }) => <EventCard event={item} wide />}
        ListEmptyComponent={<Text style={s.empty}>No events found.</Text>}
      />
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  head: { paddingHorizontal: 20, paddingTop: 8, gap: 12 },
  search: { backgroundColor: colors.card, color: colors.text, borderRadius: radius.button, padding: 14, fontSize: 16 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
})
