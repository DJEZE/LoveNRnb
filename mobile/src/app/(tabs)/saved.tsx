import { useAuth } from '@clerk/clerk-expo'
import { Link } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SignedOut } from '@/components/SignedOut'
import { api, formatDate, type SavedEvent } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { colors, radius } from '@/lib/theme'

export default function Saved() {
  const { isSignedIn } = useAuth()
  const getToken = useTokenGetter()
  const [items, setItems] = useState<SavedEvent[]>([])
  const load = useCallback(async () => { try { setItems(await api.saved(getToken)) } catch {} }, [getToken])
  useEffect(() => { if (isSignedIn) void load() }, [isSignedIn, load])

  if (!isSignedIn) return <SafeAreaView style={s.root}><SignedOut message="Sign in to save events." /></SafeAreaView>
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <Text style={s.title}>Saved</Text>
      <FlatList
        data={items}
        keyExtractor={(e) => e.slug}
        contentContainerStyle={{ padding: 20, gap: 12 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.text} />}
        ListEmptyComponent={<Text style={s.empty}>Events you save will show up here.</Text>}
        renderItem={({ item }) => (
          <Link href={{ pathname: '/event/[slug]', params: { slug: item.slug } }} asChild>
            <Pressable style={s.row}>
              <View>
                <Text style={s.name}>{item.name}</Text>
                <Text style={s.date}>{formatDate(item.startsAt)}</Text>
              </View>
            </Pressable>
          </Link>
        )}
      />
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', paddingHorizontal: 20, paddingTop: 8 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
  row: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' },
  date: { color: colors.gold, marginTop: 4 },
})
