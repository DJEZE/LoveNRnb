import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { colors } from '@/lib/theme'

/** Shown on Door screens until the server first says who this is. */
export function StaffCheck({ failed, retry }: { failed: boolean; retry: () => void }) {
  return (
    <View style={s.center}>
      <ActivityIndicator color={colors.text} />
      {failed ? (
        <>
          <Text style={s.muted}>Could not check your account. Check your connection.</Text>
          <Pressable style={s.retry} onPress={retry} accessibilityRole="button"><Text style={s.text}>Try again</Text></Pressable>
        </>
      ) : null}
    </View>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  text: { color: colors.text, fontWeight: '700' },
})
