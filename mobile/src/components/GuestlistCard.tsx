import { Ionicons } from '@expo/vector-icons'
import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Avatar } from '@/components/Avatar'
import { api, type Guestlist } from '@/lib/api'
import { colors, radius } from '@/lib/theme'

/**
 * Same card as the website event page: "{count} going", up to 3 overlapping photos, and a View button
 * that opens the full list. Hidden when the event's switch is off or nobody is going (server decides).
 */
export function GuestlistCard({ slug }: { slug: string }) {
  const [list, setList] = useState<Guestlist | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => { api.guestlist(slug).then(setList).catch(() => setList(null)) }, [slug])
  if (!list?.enabled) return null
  const slots = Math.min(3, Math.max(list.people.length, list.count >= 3 ? 3 : list.count))
  return (
    <>
      <View style={s.card}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Guestlist</Text>
          <Text style={s.sub}>{list.displayCount} going</Text>
        </View>
        <View style={s.faces}>
          {Array.from({ length: slots }, (_, i) => {
            const p = list.people[i]
            return (
              <View key={i} style={[s.face, i > 0 && { marginLeft: -10 }]}>
                {p ? <Avatar url={p.imageUrl} name={p.name} size={32} /> : <View style={s.blank}><Ionicons name="person" size={16} color={colors.muted} /></View>}
              </View>
            )
          })}
        </View>
        <Pressable style={s.view} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="View guestlist">
          <Text style={s.viewText}>View</Text>
        </Pressable>
      </View>
      <GuestlistSheet slug={slug} first={list} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

function GuestlistSheet({ slug, first, open, onClose }: { slug: string; first: Guestlist; open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  const [people, setPeople] = useState(first.people)
  const [left, setLeft] = useState(first.more)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => { setPeople(first.people); setLeft(first.more) }, [first])

  async function more() {
    setLoading(true); setError(false)
    try {
      const next = await api.guestlist(slug, people.length)
      setPeople((cur) => [...cur, ...next.people])
      setLeft(next.people.length === 0 ? 0 : next.more)
    } catch { setError(true) } finally { setLoading(false) }
  }

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 8 }]}>
        <View style={s.head}>
          <View>
            <Text style={s.sheetTitle}>Guestlist</Text>
            <Text style={s.sub}>{first.displayCount} going</Text>
          </View>
          <Pressable style={s.close} onPress={onClose} hitSlop={10} accessibilityLabel="Close guestlist">
            <Ionicons name="close" size={20} color={colors.text} />
          </Pressable>
        </View>
        <FlatList
          data={people}
          keyExtractor={(p, i) => `${p.name}-${i}`}
          ListEmptyComponent={<Text style={s.empty}>Guests with accounts show up here.</Text>}
          renderItem={({ item }) => (
            <View style={s.row}>
              <Avatar url={item.imageUrl} name={item.name} size={40} />
              <Text style={s.name}>{item.name}</Text>
            </View>
          )}
          ListFooterComponent={
            left > 0 || error ? (
              <View style={s.foot}>
                {left > 0 ? <Text style={s.sub}>and {left} more</Text> : null}
                {error ? <Text style={{ color: colors.red }}>Could not load more names.</Text> : null}
                {left > 0 ? (
                  <Pressable style={s.more} onPress={more} disabled={loading}>
                    {loading ? <ActivityIndicator color={colors.text} /> : <Text style={s.moreText}>Show more</Text>}
                  </Pressable>
                ) : null}
              </View>
            ) : <View />
          }
        />
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 14, marginTop: 14 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  sub: { color: colors.muted, fontSize: 14, marginTop: 2 },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { borderRadius: 18, borderWidth: 2, borderColor: colors.card },
  blank: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  view: { backgroundColor: colors.text, borderRadius: radius.pill, paddingHorizontal: 16, height: 34, alignItems: 'center', justifyContent: 'center' },
  viewText: { color: '#000', fontWeight: '700', fontSize: 14 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)' },
  sheet: { maxHeight: '85%', backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  name: { color: colors.text, fontSize: 15 },
  empty: { color: colors.muted, padding: 24 },
  foot: { padding: 16, gap: 10, alignItems: 'flex-start' },
  more: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 16, height: 38, alignItems: 'center', justifyContent: 'center' },
  moreText: { color: colors.text, fontWeight: '700' },
})
