import { useAuth } from '@clerk/clerk-expo'
import { FontAwesome5, Ionicons } from '@expo/vector-icons'
import { createEventInCalendarAsync } from 'expo-calendar/legacy'
import { Image } from 'expo-image'
import * as Location from 'expo-location'
import * as MailComposer from 'expo-mail-composer'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import MapView, { Marker } from 'react-native-maps'
import { PhotoViewer } from '@/components/Gallery'
import { GuestlistCard } from '@/components/GuestlistCard'
import { api, type EventTiers } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { useEvents } from '@/lib/events'
import { colors, radius } from '@/lib/theme'

// Order follows the website event page (components/event/PublicEventPage.tsx). All data comes from
// GET /api/mobile/events/[slug], which reads the same source and helpers as the website.
export default function EventDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const { events } = useEvents()
  const { isSignedIn } = useAuth()
  const getToken = useTokenGetter()
  const listed = events.find((e) => e.slug === slug)
  const [full, setFull] = useState<EventTiers | null>(null)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState(false)
  const [page, setPage] = useState(0)
  const [more, setMore] = useState(false)
  const [viewer, setViewer] = useState<number | null>(null)
  const [coord, setCoord] = useState<{ latitude: number; longitude: number } | null>(null)
  const { width } = useWindowDimensions()

  // Counts the visit for the admin Event Overview. The page never waits for it.
  useEffect(() => { api.eventView(slug).catch(() => {}) }, [slug])
  useEffect(() => { api.eventTiers(slug).then(setFull).catch(() => setFailed(true)) }, [slug])
  useEffect(() => {
    if (!isSignedIn) return
    api.saved(getToken).then((list) => setSaved(list.some((e) => e.slug === slug))).catch(() => {})
  }, [isSignedIn, getToken, slug])

  const address = full?.details.address ?? null
  useEffect(() => {
    if (!address) return
    // Try the street address first, then the venue name and city.
    const tries = [address, full ? `${full.venue.name}, ${full.venue.city}, ${full.venue.state}` : '']
    ;(async () => {
      for (const q of tries.filter(Boolean)) {
        try {
          const [p] = await Location.geocodeAsync(q)
          if (p) { setCoord({ latitude: p.latitude, longitude: p.longitude }); return }
        } catch {}
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, full?.venue.name])

  if (!full) {
    return <View style={s.root}><Text style={[s.muted, { padding: 24, paddingTop: 120 }]}>{failed ? 'Could not load this event. Check your connection.' : 'Loading…'}</Text></View>
  }
  const d = full.details
  const images = d.images.length > 0 ? d.images : listed?.imageUrl ? [listed.imageUrl] : []

  const toggleSave = async () => {
    if (!isSignedIn) return router.push('/sign-in')
    setSaved(!saved)
    try { await api.setSaved(getToken, full.slug, !saved) } catch { setSaved(saved) }
  }
  const contact = async () => {
    if (await MailComposer.isAvailableAsync()) {
      await MailComposer.composeAsync({ recipients: [d.host.email], subject: full.name })
    } else {
      Alert.alert('Contact', `Email ${d.host.email} to reach the host.`)
    }
  }
  const addToCalendar = async () => {
    try {
      await createEventInCalendarAsync({
        title: full.name,
        startDate: new Date(full.startsAt),
        endDate: d.endsAt ? new Date(d.endsAt) : new Date(new Date(full.startsAt).getTime() + 3 * 3600 * 1000),
        location: address ?? full.venue.name,
        notes: d.description,
        timeZone: d.timeZone,
      })
    } catch {
      Alert.alert('Calendar', 'Could not open your calendar.')
    }
  }
  const place = address ?? `${full.venue.name}, ${full.venue.city}, ${full.venue.state}`
  const openGoogle = () => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`)
  const copyAddress = () => Share.share({ message: place })
  const openMaps = () => Linking.openURL(`http://maps.apple.com/?daddr=${encodeURIComponent(place)}&dirflg=d`)
  const when = `${d.schedule.date} · ${d.schedule.time}`

  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
        {images.length > 0 ? (
          <View>
            <ScrollView
              horizontal pagingEnabled showsHorizontalScrollIndicator={false}
              onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
              scrollEventThrottle={16}
            >
              {images.map((uri, i) => <Pressable key={uri} onPress={() => setViewer(i)}><Image source={{ uri }} style={{ width, aspectRatio: 1, backgroundColor: colors.surface }} contentFit="cover" /></Pressable>)}
            </ScrollView>
            {images.length > 1 ? (
              <View style={s.dots}>
                {images.map((uri, i) => <View key={uri} style={[s.dot, i === page && s.dotOn]} />)}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={s.body}>
          <Text style={s.name}>{full.name}</Text>
          {d.doorsLabel ? <Text style={s.muted}>Doors {d.doorsLabel}</Text> : null}
          <Text style={s.age}>{d.agePolicy}</Text>
          {d.host.name ? (
            <View style={s.hostRow}>
              <Text style={s.host}>Hosted by {d.host.name}</Text>
              {d.host.verified ? <Ionicons name="checkmark-circle" size={17} color={colors.gold} /> : null}
            </View>
          ) : null}
          <Text style={s.venue}>{full.venue.name}</Text>
          <Text style={s.when}>{when}</Text>

          <View style={s.actions}>
            <Pressable style={s.icon} onPress={toggleSave} accessibilityLabel="Save"><Ionicons name={saved ? 'heart' : 'heart-outline'} size={22} color={saved ? colors.red : colors.text} /></Pressable>
            <Pressable style={s.icon} onPress={() => Share.share({ message: `${full.name} — ${listed?.url ?? ''}`, url: listed?.url })} accessibilityLabel="Share"><Ionicons name="share-outline" size={22} color={colors.text} /></Pressable>
          </View>

          <GuestlistCard slug={slug} />

          {d.description ? <View style={s.summary}><Text style={s.summaryText}>{d.description}</Text></View> : null}

          {d.lineup.length > 0 ? (
            <View style={s.block}>
              <Text style={s.label}>LINEUP</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {d.lineup.map((p) => (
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

          {d.host.name ? (
            <View style={s.block}>
              <Text style={s.label}>HOSTED BY</Text>
              <View style={s.card}>
                <Text style={s.venue}>{d.host.name}</Text>
                <Text style={s.muted}>{d.host.verified ? 'Verified host · ' : ''}Powered by LoveNRnB</Text>
                <Pressable style={s.outline} onPress={contact}><Text style={s.outlineText}>CONTACT</Text></Pressable>
              </View>
            </View>
          ) : null}

          {d.about ? (
            <View style={s.block}>
              <Text style={s.h}>{full.name}</Text>
              <Text style={s.muted}>{d.schedule.date} | {full.venue.city || full.venue.name}</Text>
              <Text style={s.desc} numberOfLines={more ? undefined : 6}>{d.about}</Text>
              {d.about.length > 280 ? (
                <Pressable onPress={() => setMore((v) => !v)}><Text style={s.link}>{more ? 'Show less' : 'Read more'}</Text></Pressable>
              ) : null}
            </View>
          ) : null}

          {d.spotify ? (
            <Pressable style={[s.card, s.song]} onPress={() => Linking.openURL(d.spotify!.openUrl)} accessibilityLabel={`Play ${d.spotify.title} on Spotify`}>
              <View style={s.songArt}>
                {d.spotify.artUrl ? <Image source={{ uri: d.spotify.artUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                <View style={s.songShade}><Ionicons name="play" size={18} color={colors.text} /></View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.songTitle} numberOfLines={1}>{d.spotify.title}</Text>
                {d.spotify.artist ? <Text style={s.muted} numberOfLines={1}>{d.spotify.artist}</Text> : null}
              </View>
              <FontAwesome5 name="spotify" size={34} color="#1DB954" />
            </Pressable>
          ) : null}

          <View style={s.block}>
            <Text style={s.label}>LOCATION</Text>
            {coord ? (
              <View style={s.mapWrap}>
                <MapView
                  style={StyleSheet.absoluteFill}
                  initialRegion={{ ...coord, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
                  scrollEnabled={false} zoomEnabled={false} pitchEnabled={false} rotateEnabled={false}
                  userInterfaceStyle="dark"
                >
                  <Marker coordinate={coord} title={full.venue.name} pinColor={colors.red} />
                </MapView>
                <Pressable style={s.mapBtn} onPress={openMaps}><Text style={s.mapBtnText}>Maps</Text></Pressable>
              </View>
            ) : null}
            <Text style={s.venue}>{full.venue.name}</Text>
            <Pressable onPress={openMaps}><Text style={s.mapLink}>{place}</Text></Pressable>
            <View style={s.locRow}>
              <Pressable style={s.locBtn} onPress={openMaps}><Text style={s.outlineText}>APPLE MAPS</Text></Pressable>
              <Pressable style={s.locBtn} onPress={openGoogle}><Text style={s.outlineText}>GOOGLE MAPS</Text></Pressable>
              <Pressable style={s.locBtn} onPress={copyAddress}><Text style={s.outlineText}>COPY ADDRESS</Text></Pressable>
            </View>
            <Pressable style={[s.outline, { alignSelf: 'flex-start' }]} onPress={addToCalendar}><Text style={s.outlineText}>ADD TO CALENDAR</Text></Pressable>
          </View>
        </View>
      </ScrollView>

      <PhotoViewer photos={images.map((src) => ({ src }))} index={viewer} onClose={() => setViewer(null)} />
      <View style={s.bar}>
        <Pressable
          style={[s.buy, !d.buy.enabled && { opacity: 0.4 }]}
          disabled={!d.buy.enabled}
          onPress={() => router.push({ pathname: '/checkout/[slug]', params: { slug: full.slug } })}
        >
          <Text style={s.buyText}>{d.buy.label}</Text>
        </Pressable>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  dots: { position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotOn: { backgroundColor: colors.text },
  body: { padding: 20, gap: 6 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  host: { color: colors.text, fontSize: 15 },
  name: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: 8 },
  muted: { color: colors.muted, fontSize: 14 },
  age: { color: colors.text, marginTop: 4, fontWeight: '600' },
  venue: { color: colors.text, fontSize: 15, marginTop: 4 },
  when: { color: colors.gold, fontWeight: '700', marginTop: 4 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 14 },
  icon: { backgroundColor: colors.card, width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  summary: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, marginTop: 14 },
  summaryText: { color: '#ddd', fontSize: 15, lineHeight: 22 },
  block: { marginTop: 24, gap: 8 },
  label: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  h: { color: colors.text, fontSize: 20, fontWeight: '800' },
  desc: { color: '#ddd', fontSize: 15, lineHeight: 22 },
  link: { color: colors.gold, fontWeight: '700', marginTop: 4 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 6 },
  outline: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: colors.border, borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 18 },
  outlineText: { color: colors.text, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  perf: { width: 112, marginRight: 14 },
  perfImg: { width: 112, height: 112, borderRadius: radius.button, backgroundColor: colors.card },
  perfFallback: { alignItems: 'center', justifyContent: 'center' },
  perfInitial: { color: colors.muted, fontSize: 28, fontWeight: '800' },
  perfName: { color: colors.text, marginTop: 8, fontWeight: '700' },
  song: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  songArt: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.border },
  songShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  songTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  mapWrap: { height: 180, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.card },
  mapBtn: { position: 'absolute', right: 10, bottom: 10, backgroundColor: colors.card, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 16 },
  mapBtnText: { color: colors.text, fontWeight: '800' },
  locRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  locBtn: { backgroundColor: colors.border, borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 14 },
  mapLink: { color: colors.gold, textDecorationLine: 'underline', fontSize: 15 },
  bar: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingBottom: 34, backgroundColor: 'rgba(0,0,0,0.92)' },
  buy: { backgroundColor: colors.red, paddingVertical: 16, borderRadius: radius.button, alignItems: 'center' },
  buyText: { color: colors.text, fontSize: 17, fontWeight: '800' },
})
