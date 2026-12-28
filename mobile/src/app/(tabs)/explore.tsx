import { Ionicons } from '@expo/vector-icons'
import { useMemo, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CityPicker } from '@/components/CityPicker'
import { EventCard } from '@/components/EventCard'
import { FilterPill, type FilterOption } from '@/components/FilterPill'
import { useEvents } from '@/lib/events'
import { colors, radius } from '@/lib/theme'

type When = 'week' | 'month'
const DATES: FilterOption<When>[] = [
  { value: null, label: 'Any date' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
]

export default function Explore() {
  const { cityEvents, refresh } = useEvents()
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const [host, setHost] = useState<string | null>(null)
  const [when, setWhen] = useState<When | null>(null)
  // Brand filters come from the hosts that actually have events here, so new brands appear on their own.
  const hosts = useMemo(() => {
    const seen = new Map<string, string>()
    for (const e of cityEvents) if (e.host) seen.set(e.host.slug, e.host.name)
    return [...seen.entries()].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [cityEvents])
  // The Brand button is hidden when there is one brand or none, so a leftover choice must not keep hiding events.
  const brand = hosts.length > 1 && hosts.some((h) => h.slug === host) ? host : null
  const closeSearch = () => { setQ(''); setSearching(false) }
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const limit = when === 'week' ? Date.now() + 7 * 86_400_000 : when === 'month' ? Date.now() + 31 * 86_400_000 : Infinity
    return cityEvents.filter((e) =>
      (!needle || `${e.name} ${e.venue.name} ${e.venue.city} ${e.host?.name ?? ''}`.toLowerCase().includes(needle)) &&
      (!brand || e.host?.slug === brand) &&
      new Date(e.startsAt).getTime() <= limit)
  }, [cityEvents, q, brand, when])

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.head}>
        <View style={{ gap: 4 }}>
          <Text style={s.title}>Explore</Text>
          <CityPicker large />
        </View>
        <View style={s.filters}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={s.pills}>
            <FilterPill title="Date" value={when} options={DATES} onChange={setWhen} />
            {hosts.length > 1 ? (
              <FilterPill title="Brand" value={brand} options={[{ value: null, label: 'All brands' }, ...hosts.map((h) => ({ value: h.slug, label: h.name }))]} onChange={setHost} />
            ) : null}
          </ScrollView>
          <Pressable onPress={() => (searching ? closeSearch() : setSearching(true))} hitSlop={10} accessibilityRole="button" accessibilityLabel={searching ? 'Close search' : 'Search events'} accessibilityState={{ expanded: searching }}>
            <Ionicons name="search" size={24} color={colors.text} />
          </Pressable>
        </View>
        {searching ? (
          <View style={s.search}>
            <TextInput style={s.searchInput} value={q} onChangeText={setQ} placeholder="Search events" placeholderTextColor={colors.muted} autoCorrect={false} autoFocus returnKeyType="search" />
            <Pressable onPress={closeSearch} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear and close search">
              <Ionicons name="close" size={20} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}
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
  title: { color: colors.text, fontSize: 32, fontWeight: '800' },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pills: { flexDirection: 'row', gap: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.button, paddingHorizontal: 14 },
  searchInput: { flex: 1, minWidth: 0, color: colors.text, paddingVertical: 14, fontSize: 16 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
})
