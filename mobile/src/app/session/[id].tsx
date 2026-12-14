import { Image } from 'expo-image'
import { useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { api, type CqSessionDetail } from '@/lib/api'
import { colors, radius } from '@/lib/theme'

// A Close Quarterz session. On the website these are published videos (they have no ticket page);
// they open in the in-app browser. Ticketed Close Quarterz dates are events and open the event screen.
export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [v, setV] = useState<CqSessionDetail | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => { api.cqSession(id).then(setV).catch(() => setError(true)) }, [id])

  if (error) return <View style={s.center}><Text style={s.muted}>Could not load this session.</Text></View>
  if (!v) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  const views = v.viewCount ? `${v.viewCount >= 1000 ? `${(v.viewCount / 1000).toFixed(1)}k` : v.viewCount} views` : null
  return (
    <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: 48 }}>
      {v.thumbnailUrl ? <Image source={{ uri: v.thumbnailUrl }} style={s.img} contentFit="cover" /> : <View style={s.img} />}
      <View style={s.body}>
        <Text style={s.kicker}>{v.category === 'dj_session' ? 'DJ SESSION' : 'ARTIST SESSION'}{v.genre ? ` · ${v.genre.toUpperCase()}` : ''}</Text>
        <Text style={s.name}>{v.artistName ?? v.title}</Text>
        {v.artistName ? <Text style={s.muted}>{v.title}</Text> : null}
        {views ? <Text style={s.muted}>{views}</Text> : null}
        {v.description ? <Text style={s.desc}>{v.description}</Text> : null}
        <Pressable style={({ pressed }) => [s.btn, pressed && { opacity: 0.7 }]} onPress={() => WebBrowser.openBrowserAsync(v.watchUrl)}>
          <Text style={s.btnText}>Watch session</Text>
        </Pressable>
        {v.instagramUrl ? (
          <Pressable style={({ pressed }) => [s.btnAlt, pressed && { opacity: 0.7 }]} onPress={() => WebBrowser.openBrowserAsync(v.instagramUrl!)}>
            <Text style={s.btnText}>Instagram</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  img: { width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.surface, marginTop: 0 },
  body: { padding: 20, gap: 8 },
  kicker: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  name: { color: colors.text, fontSize: 28, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 14 },
  desc: { color: '#ddd', fontSize: 15, lineHeight: 22, marginTop: 8 },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 16, alignItems: 'center', marginTop: 16 },
  btnAlt: { backgroundColor: colors.card, borderRadius: radius.button, paddingVertical: 16, alignItems: 'center' },
  btnText: { color: colors.text, fontSize: 16, fontWeight: '800' },
})
