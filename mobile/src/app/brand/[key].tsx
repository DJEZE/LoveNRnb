import { useLocalSearchParams } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { EventCard } from '@/components/EventCard'
import { useEvents } from '@/lib/events'
import { colors } from '@/lib/theme'
import type { AppEvent } from '@/lib/api'

type Brand = { name: string; tagline: string; about: string; match: (e: AppEvent) => boolean }

const BRANDS: Record<string, Brand> = {
  live: {
    name: 'LoveNRnB Live',
    tagline: 'Concerts & DJ Experiences',
    about: 'A traveling R&B concert and party experience, blending the energy of a nightlife event with the soul of a live music performance. Intimate venues, top tier sound, and R&B artists performing live alongside DJ sets that keep the energy going all night.',
    match: (e) => e.brand === 'lovenrnb' && !/fest|close quarterz/i.test(e.name),
  },
  fest: {
    name: 'LoveNRnB Fest',
    tagline: 'The festival experience',
    about: 'The flagship annual R&B festival experience in Houston, TX. 1,000+ attendees, 1M+ social media views, and performances from Jacquees, Kaash Paige, and more.',
    match: (e) => /fest/i.test(e.name),
  },
  offthewall: {
    name: 'OffTheWall',
    tagline: 'Music. Dancing. Energy.',
    about: 'OffTheWall is bringing the party back. Hip-Hop, R&B, Bounce, Afrobeats, Dancehall, House and everything in between. Come as you are, bring your energy and get OffTheWall. 21+.',
    match: (e) => e.brand === 'offthewall',
  },
  closequarterz: {
    name: 'Close Quarterz',
    tagline: 'Live performances',
    about: 'An in-person music experience blending live artists and DJs in Houston. Only a few will witness in person. A LoveNRnB property.',
    match: (e) => /close quarterz/i.test(e.name),
  },
}

export default function BrandScreen() {
  const { key } = useLocalSearchParams<{ key: string }>()
  const { events } = useEvents()
  const brand = BRANDS[key]
  if (!brand) return null
  const list = events.filter(brand.match)
  return (
    <ScrollView style={s.root} contentContainerStyle={s.pad}>
      <Text style={s.kicker}>{brand.tagline.toUpperCase()}</Text>
      <Text style={s.name}>{brand.name}</Text>
      <Text style={s.about}>{brand.about}</Text>
      <Text style={s.h}>Upcoming</Text>
      {list.length === 0 ? <Text style={s.muted}>No upcoming dates right now. Check back soon.</Text> : (
        <View>{list.map((e) => <EventCard key={e.slug} event={e} wide />)}</View>
      )}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 20, paddingTop: 110, gap: 10 },
  kicker: { color: colors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 },
  name: { color: colors.text, fontSize: 32, fontWeight: '800' },
  about: { color: '#ddd', fontSize: 16, lineHeight: 23, marginBottom: 12 },
  h: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 8 },
  muted: { color: colors.muted },
})
