import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, radius } from '@/lib/theme'

export type FilterOption<T extends string> = { value: T | null; label: string }

/** A filter button that opens a short list. When set, it fills in, shows the choice, and gets an x to clear it. */
export function FilterPill<T extends string>({ title, value, options, onChange }: {
  title: string
  value: T | null
  options: FilterOption<T>[]
  onChange: (value: T | null) => void
}) {
  const [open, setOpen] = useState(false)
  const insets = useSafeAreaInsets()
  const chosen = value === null ? null : options.find((o) => o.value === value) ?? null

  return (
    <>
      <View style={[s.pill, chosen && s.pillOn]}>
        <Pressable style={[s.main, chosen && s.mainOn]} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={chosen ? `${title}: ${chosen.label}` : title}>
          <Text style={[s.text, chosen && s.textOn]} numberOfLines={1}>{chosen?.label ?? title}</Text>
          {chosen ? null : <Ionicons name="chevron-down" size={14} color={colors.muted} />}
        </Pressable>
        {chosen ? (
          <Pressable style={s.clear} onPress={() => onChange(null)} accessibilityRole="button" accessibilityLabel={`Clear ${title.toLowerCase()} filter`}>
            <Ionicons name="close" size={16} color={colors.bg} />
          </Pressable>
        ) : null}
      </View>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={s.wrap}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close" />
          <View style={[s.sheet, { paddingBottom: insets.bottom + 12 }]}>
            <Text style={s.title}>{title}</Text>
            <ScrollView bounces={false}>
              {options.map((o, i) => (
                <Pressable key={o.value ?? 'any'} style={[s.row, i > 0 && s.divider]} onPress={() => { onChange(o.value); setOpen(false) }} accessibilityRole="button" accessibilityState={{ selected: o.value === (chosen?.value ?? null) }}>
                  <Text style={s.rowText}>{o.label}</Text>
                  {o.value === (chosen?.value ?? null) ? <Ionicons name="checkmark" size={20} color={colors.text} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  )
}

const s = StyleSheet.create({
  pill: { height: 36, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill },
  pillOn: { backgroundColor: colors.text, borderColor: colors.text },
  main: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 },
  mainOn: { paddingRight: 4 },
  text: { color: colors.text, fontSize: 14, fontWeight: '600', maxWidth: 200 },
  textOn: { color: colors.bg },
  clear: { height: 36, justifyContent: 'center', paddingLeft: 4, paddingRight: 12 },
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { maxHeight: '70%', backgroundColor: colors.card, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, paddingHorizontal: 20, paddingTop: 18 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 4 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#3a3a3a' },
  rowText: { color: colors.text, fontSize: 16 },
})
