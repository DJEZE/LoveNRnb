import { Image } from 'expo-image'
import { StyleSheet, Text, View } from 'react-native'
import { colors } from '@/lib/theme'

export function initialsOf(name?: string | null, email?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length > 0) return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
  return (email?.[0] ?? '?').toUpperCase()
}

/** Round photo with an initials fallback. */
export function Avatar({ url, name, email, size = 32 }: { url?: string | null; name?: string | null; email?: string | null; size?: number }) {
  const box = { width: size, height: size, borderRadius: size / 2 }
  if (url) return <Image source={{ uri: url }} style={[box, s.img]} contentFit="cover" transition={150} />
  return (
    <View style={[box, s.fallback]}>
      <Text style={[s.initials, { fontSize: Math.max(11, size * 0.38) }]}>{initialsOf(name, email)}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  img: { backgroundColor: colors.card },
  fallback: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  initials: { color: colors.text, fontWeight: '800' },
})
