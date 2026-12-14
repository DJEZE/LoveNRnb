import { useAuth } from '@clerk/clerk-expo'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { api, cityLabel, formatDate, formatTime, type EventTiers } from '@/lib/api'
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
  const [full, setFull] = useState<EventTiers | null>(null)
  const { width } = useWindowDimensions()

  // Full event page content (all images, lineup, long description, address) from the same data as the website page.
  useEffect(() => {
    api.eventTiers(slug).then(setFull).catch(() => {})
  }, [slug])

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
        {full && full.details.images.length > 1 ? (
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
            {full.details.images.map((uri) => <Image key={uri} source={{ uri }} style={{ width, aspectRatio: 1, backgroundColor: colors.surface }} contentFit="cover" />)}
          </ScrollView>
        ) : (
          <Image source={full?.details.images[0] ?? event.imageUrl ? { uri: full?.details.images[0] ?? event.imageUrl! } : undefined} style={s.img} contentFit="cover" />
        )}
        <View style={s.body}>
          <Text style={s.name}>{event.name}</Text>
          <Text style={s.when}>{full ? `${full.details.schedule.date} · ${full.details.schedule.time}` : formatDate(event.startsAt, tz)}</Text>
          {(full?.details.doorsLabel ?? formatTime(event.doorsAt, tz)) && event.doorsAt !== event.startsAt ? (
            <Text style={s.muted}>Doors {full?.details.doorsLabel ?? formatTime(event.doorsAt, tz)}</Text>
          ) : null}
          <Text style={s.age}>{event.agePolicy}</Text>
          <Text style={s.venue}>{event.venue.name}</Text>
          <Text style={s.desc}>{(full?.details.description ?? event.description).trim()}</Text>
          {full && full.details.lineup.length > 0 ? (
            <View style={s.block}>
              <Text style={s.h}>Lineup</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {full.details.lineup.map((p) => (
                  <View key={p.id} style={s.perf}>
                    {p.photoUrl ? <Image source={{ uri: p.photoUrl }} style={s.perfImg} contentFit="cover" /> : (
                      <View style={[s.perfImg, s.perfFallback]}><Text style={s.perfInitial}>{p.name.slice(0, 1)}</Text></View>
                    )}
                    <Text style={s.perfName}>{p.name}</Text>
                    <Text style={s.muted}>{p.role}</Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}
          {full?.details.about ? (
            <View style={s.block}>
              <Text style={s.h}>{event.name}</Text>
              <Text style={s.muted}>{full.details.schedule.date} | {event.venue.city}</Text>
              <Text style={s.desc}>{full.details.about}</Text>
            </View>
          ) : null}
          <View style={s.block}>
            <Text style={s.h}>Location</Text>
            <Text style={s.venue}>{event.venue.name}</Text>
            {full?.details.address ? (
              <Pressable onPress={() => Linking.openURL(`http://maps.apple.com/?q=${encodeURIComponent(full.details.address!)}`)}>
                <Text style={s.mapLink}>{full.details.address}</Text>
              </Pressable>
            ) : <Text style={s.muted}>{cityLabel(event.venue)}</Text>}
          </View>
          <View style={s.block}>
            <Text style={s.h}>Hosted by</Text>
            <Text style={s.venue}>LoveNRnB</Text>
            <Text style={s.muted}>Verified host</Text>
          </View>
          <View style={s.actions}>
            <Pressable style={s.icon} onPress={toggleSave}><Ionicons name={saved ? 'heart' : 'heart-outline'} size={22} color={saved ? colors.red : colors.text} /></Pressable>
            <Pressable style={s.icon} onPress={() => Share.share({ message: `${event.name} — ${event.url}`, url: event.url })}><Ionicons name="share-outline" size={22} color={colors.text} /></Pressable>
          </View>
        </View>
      </ScrollView>
      <View style={s.bar}>
        <Pressable style={s.buy} onPress={() => router.push({ pathname: '/checkout/[slug]', params: { slug: event.slug } })}>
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
  venue: { color: colors.text, fontSize: 15, marginTop: 6 },
  block: { marginTop: 22, gap: 6 },
  h: { color: colors.text, fontSize: 18, fontWeight: '800' },
  perf: { width: 112, marginRight: 14, marginTop: 6 },
  perfImg: { width: 112, height: 112, borderRadius: radius.button, backgroundColor: colors.card },
  perfFallback: { alignItems: 'center', justifyContent: 'center' },
  perfInitial: { color: colors.muted, fontSize: 28, fontWeight: '800' },
  perfName: { color: colors.text, marginTop: 8, fontWeight: '700' },
  mapLink: { color: colors.gold, textDecorationLine: 'underline', fontSize: 15 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 18 },
  icon: { backgroundColor: colors.card, width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingBottom: 34, backgroundColor: 'rgba(0,0,0,0.92)' },
  buy: { backgroundColor: colors.red, paddingVertical: 16, borderRadius: radius.button, alignItems: 'center' },
  buyText: { color: colors.text, fontSize: 17, fontWeight: '800' },
})
