import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useEvents } from '@/lib/events'
import { colors, radius } from '@/lib/theme'

/** `large` is the Explore header: a big city name with a chevron. The list behind it is the same. */
export function CityPicker({ large = false }: { large?: boolean }) {
  const { city, cities, setCity, detectCity } = useEvents()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const list = cities.filter((c) => c.toLowerCase().includes(q.toLowerCase()))

  return (
    <>
      <Pressable style={s.trigger} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Change city">
        {large ? null : <Ionicons name="location-sharp" size={16} color={colors.red} />}
        <Text style={[s.city, large && s.cityLarge]}>{large ? city.split(',')[0] : city}</Text>
        <Ionicons name="chevron-down" size={large ? 20 : 16} color={colors.muted} />
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={s.sheet}>
          <View style={s.head}>
            <Text style={s.title}>Choose your city</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={12}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
          </View>
          <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Search markets" placeholderTextColor={colors.muted} autoCorrect={false} />
          <Pressable style={s.detect} onPress={async () => { if (await detectCity()) setOpen(false) }}>
            <Ionicons name="navigate" size={16} color={colors.gold} />
            <Text style={s.detectText}>Use my current location</Text>
          </Pressable>
          <FlatList
            data={list}
            keyExtractor={(c) => c}
            renderItem={({ item }) => (
              <Pressable style={s.row} onPress={() => { setCity(item); setOpen(false); setQ('') }}>
                <Text style={[s.rowText, item === city && { color: colors.gold }]}>{item}</Text>
                {item === city && <Ionicons name="checkmark" size={20} color={colors.gold} />}
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </>
  )
}

const s = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  city: { color: colors.text, fontSize: 16, fontWeight: '600' },
  cityLarge: { fontSize: 20, fontWeight: '700' },
  sheet: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  search: { backgroundColor: colors.card, color: colors.text, borderRadius: radius.button, padding: 14, fontSize: 16 },
  detect: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 },
  detectText: { color: colors.gold, fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  rowText: { color: colors.text, fontSize: 17 },
})
