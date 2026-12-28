import { useEffect, useState } from 'react'
import { useUser } from '@clerk/clerk-expo'
import { Image } from 'expo-image'
import { Link, router } from 'expo-router'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Avatar } from '@/components/Avatar'
import { CityPicker } from '@/components/CityPicker'
import { EventCard } from '@/components/EventCard'
import { SITE_URL, api, cityLabel, formatDate, type BrandTile } from '@/lib/api'
import { useEvents } from '@/lib/events'
import { colors, radius } from '@/lib/theme'

// Only used if the request fails: the tiles are read from /api/mobile/brands (editable in the website admin).
const BRANDS = [
  { name: 'LoveNRnB Live', sub: 'Concerts & DJ Experiences', img: `${SITE_URL}/images/hero-concert.jpg`, key: 'live' },
  { name: 'LoveNRnB Fest', sub: 'The festival experience', img: `${SITE_URL}/images/fest-jacquees-stage.jpg`, key: 'fest' },
  { name: 'OffTheWall', sub: 'Music. Dancing. Energy.', img: `${SITE_URL}/images/offthewall-logo.png`, key: 'offthewall' },
  { name: 'Close Quarterz', sub: 'Live performances', img: `${SITE_URL}/images/cq-og.jpg`, key: 'closequarterz' },
]

export default function Home() {
  const [tiles, setTiles] = useState<BrandTile[] | null | undefined>(undefined)
  useEffect(() => { api.brandTiles().then(setTiles).catch(() => setTiles(null)) }, [])
  // undefined = still loading (show nothing yet), null = request failed. Otherwise the server's list decides which
  // tiles show, even when it is empty: only brands with tickets on sale (new ones like Bald Kitty Fridays appear without an app change).
  const brands = tiles === undefined ? [] : tiles !== null
    ? tiles.map((t) => ({ key: t.key, name: t.name, sub: t.tagline, img: t.image ?? BRANDS.find((b) => b.key === t.key)?.img ?? `${SITE_URL}/images/hero-concert.jpg` }))
    : BRANDS
  const { cityEvents, loading, error, refresh } = useEvents()
  const { user } = useUser()
  const featured = cityEvents[0]
  // Every upcoming event in the city (the featured one included), soonest first, so there is always something to swipe.
  const upcoming = cityEvents.slice(0, 20)

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={s.scroll}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={colors.text} />}
      >
        <View style={s.top}>
          <Image source={require('../../../assets/images/lovenrnb-logo.png')} style={s.logo} contentFit="contain" />
          <Link href="/(tabs)/profile" asChild><Pressable hitSlop={10}><Avatar url={user?.hasImage ? user.imageUrl : null} name={user?.fullName} email={user?.primaryEmailAddress?.emailAddress} size={34} /></Pressable></Link>
        </View>
        <CityPicker />

        {loading && <ActivityIndicator color={colors.text} style={{ marginTop: 48 }} />}
        {error && <Text style={s.muted}>Couldn&apos;t load events. Pull to refresh.</Text>}
        {!loading && !error && !featured && <Text style={s.muted}>No upcoming events in this city yet.</Text>}

        {featured && (
          <Link href={{ pathname: '/event/[slug]', params: { slug: featured.slug } }} asChild>
            <Pressable style={s.featured}>
              <Image source={featured.imageUrl ? { uri: featured.imageUrl } : undefined} style={s.featImg} contentFit="cover" transition={200} />
              <View style={s.featBody}>
                <Text style={s.kicker}>FEATURED EXPERIENCE · {formatDate(featured.startsAt, featured.venue.timezone).toUpperCase()}</Text>
                <Text style={s.featName}>{featured.name}</Text>
                <Text style={s.muted2}>{cityLabel(featured.venue)}</Text>
                <View style={s.cta}><Text style={s.ctaText}>Get Tickets</Text></View>
              </View>
            </Pressable>
          </Link>
        )}

        {upcoming.length > 0 && (
          <>
            <View style={s.sectionHead}>
              <Text style={s.h2}>Upcoming Experiences</Text>
              <Link href="/(tabs)/explore"><Text style={s.link}>View all</Text></Link>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={234} snapToAlignment="start">
              {upcoming.map((e) => <EventCard key={e.slug} event={e} />)}
            </ScrollView>
          </>
        )}

        {brands.length > 0 && (
          <>
            <Text style={[s.h2, { marginTop: 28 }]}>Explore Experiences</Text>
            <View style={s.grid}>
              {brands.map((b) => (
                <Pressable key={b.name} style={s.brand} onPress={() => router.push({ pathname: '/brand/[key]', params: { key: b.key } })}>
                  <Image source={{ uri: b.img }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  <View style={s.brandShade} />
                  <Text style={s.brandName}>{b.name}</Text>
                  <Text style={s.brandSub}>{b.sub}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: 20, paddingBottom: 32 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  logo: { width: 64, height: 40 },
  muted: { color: colors.muted, marginTop: 32, textAlign: 'center' },
  muted2: { color: colors.muted, fontSize: 14 },
  featured: { marginTop: 18, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.card },
  featImg: { width: '100%', aspectRatio: 1, backgroundColor: colors.surface },
  featBody: { padding: 16, gap: 6 },
  kicker: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  featName: { color: colors.text, fontSize: 26, fontWeight: '800' },
  cta: { marginTop: 10, backgroundColor: colors.red, paddingVertical: 14, borderRadius: radius.button, alignItems: 'center' },
  ctaText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 28, marginBottom: 12 },
  h2: { color: colors.text, fontSize: 20, fontWeight: '800' },
  link: { color: colors.gold, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  brand: { width: '48%', aspectRatio: 1, borderRadius: radius.card, overflow: 'hidden', justifyContent: 'flex-end', padding: 12, backgroundColor: colors.card },
  brandShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  brandName: { color: colors.text, fontWeight: '800', fontSize: 16 },
  brandSub: { color: '#ddd', fontSize: 12 },
})
