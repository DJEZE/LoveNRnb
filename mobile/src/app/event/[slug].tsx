import { useAuth } from '@clerk/clerk-expo'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { router, useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { api, cityLabel, formatDate, formatTime } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { useEvents } from '@/lib/events'
import { colors, radius } from '@/lib/theme'

export default function EventDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const { events } = useEvents()
  const { isSignedIn } = useAuth()
  const getToken = useTokenGetter()
  const event = events.find((e) => e.slug === slug)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!isSignedIn) return
    api.saved(getToken).then((list) => setSaved(list.some((e) => e.slug === slug))).catch(() => {})
  }, [isSignedIn, getToken, slug])

  if (!event) return <View style={s.root}><Text style={s.muted}>Event not found.</Text></View>

  const toggleSave = async () => {
    if (!isSignedIn) return router.push('/sign-in')
    setSaved(!saved)
    try { await api.setSaved(getToken, event.slug, !saved) } catch { setSaved(saved) }
  }
  const tz = event.venue.timezone

  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <Image source={event.imageUrl ? { uri: event.imageUrl } : undefined} style={s.img} contentFit="cover" />
        <View style={s.body}>
          <Text style={s.name}>{event.name}</Text>
          <Text style={s.when}>{formatDate(event.startsAt, tz)} · Doors {formatTime(event.doorsAt, tz)}</Text>
          <Text style={s.muted}>{event.venue.name}</Text>
          <Text style={s.muted}>{event.venue.address}, {cityLabel(event.venue)}</Text>
          <Text style={s.age}>{event.agePolicy}</Text>
          <Text style={s.desc}>{event.description}</Text>
          <View style={s.actions}>
            <Pressable style={s.icon} onPress={toggleSave}><Ionicons name={saved ? 'heart' : 'heart-outline'} size={22} color={saved ? colors.red : colors.text} /></Pressable>
            <Pressable style={s.icon} onPress={() => Share.share({ message: `${event.name} — ${event.url}`, url: event.url })}><Ionicons name="share-outline" size={22} color={colors.text} /></Pressable>
          </View>
        </View>
      </ScrollView>
      <View style={s.bar}>
        <Pressable style={s.buy} onPress={() => WebBrowser.openBrowserAsync(event.url)}>
          <Text style={s.buyText}>Get Tickets</Text>
        </Pressable>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  img: { width: '100%', aspectRatio: 1, backgroundColor: colors.surface },
  body: { padding: 20, gap: 6 },
  name: { color: colors.text, fontSize: 28, fontWeight: '800' },
  when: { color: colors.gold, fontWeight: '700', marginTop: 4 },
  muted: { color: colors.muted, fontSize: 15 },
  age: { color: colors.text, marginTop: 8, fontWeight: '600' },
  desc: { color: '#ddd', fontSize: 16, lineHeight: 23, marginTop: 12 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 18 },
  icon: { backgroundColor: colors.card, width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingBottom: 34, backgroundColor: 'rgba(0,0,0,0.92)' },
  buy: { backgroundColor: colors.red, paddingVertical: 16, borderRadius: radius.button, alignItems: 'center' },
  buyText: { color: colors.text, fontSize: 17, fontWeight: '800' },
})
