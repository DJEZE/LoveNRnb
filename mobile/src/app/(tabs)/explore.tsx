import { useMemo, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CityPicker } from '@/components/CityPicker'
import { EventCard } from '@/components/EventCard'
import { useEvents } from '@/lib/events'
import { colors, radius } from '@/lib/theme'

export default function Explore() {
  const { cityEvents, refresh } = useEvents()
  const [q, setQ] = useState('')
  const [host, setHost] = useState<string | null>(null)
  const [when, setWhen] = useState<'all' | 'week' | 'month'>('all')
  // Brand filters come from the hosts that actually have events here, so new brands appear on their own.
  const hosts = useMemo(() => {
    const seen = new Map<string, string>()
    for (const e of cityEvents) if (e.host) seen.set(e.host.slug, e.host.name)
    return [...seen.entries()].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [cityEvents])
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const limit = when === 'week' ? Date.now() + 7 * 86_400_000 : when === 'month' ? Date.now() + 31 * 86_400_000 : Infinity
    return cityEvents.filter((e) =>
      (!needle || `${e.name} ${e.venue.name} ${e.venue.city} ${e.host?.name ?? ''}`.toLowerCase().includes(needle)) &&
      (!host || e.host?.slug === host) &&
      new Date(e.startsAt).getTime() <= limit)
  }, [cityEvents, q, host, when])

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.head}>
        <CityPicker />
        <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Search events" placeholderTextColor={colors.muted} autoCorrect={false} />
        {hosts.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {[{ slug: null as string | null, name: 'All Events' }, ...hosts].map((h) => (
              <Pressable key={h.slug ?? 'all'} onPress={() => setHost(h.slug)} style={[s.chip, host === h.slug && s.chipOn]}>
                <Text style={[s.chipText, host === h.slug && s.chipTextOn]}>{h.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <View style={s.chips}>
          {([['all', 'Any date'], ['week', 'This week'], ['month', 'This month']] as const).map(([k, label]) => (
            <Pressable key={k} onPress={() => setWhen(k)} style={[s.chip, when === k && s.chipOn]}>
              <Text style={[s.chipText, when === k && s.chipTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>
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
  chips: { flexDirection: 'row', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.surface, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: colors.bg },
})
