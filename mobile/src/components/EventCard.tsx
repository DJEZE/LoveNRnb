import { Image } from 'expo-image'
import { Link } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { cityLabel, formatDate, type AppEvent } from '@/lib/api'
import { colors, radius } from '@/lib/theme'

export function EventCard({ event, wide }: { event: AppEvent; wide?: boolean }) {
  return (
    <Link href={{ pathname: '/event/[slug]', params: { slug: event.slug } }} asChild>
      <Pressable style={({ pressed }) => [s.card, wide && s.wide, pressed && { opacity: 0.7 }]}>
        <Image source={event.imageUrl ? { uri: event.imageUrl } : undefined} style={s.img} contentFit="cover" transition={150} />
        <View style={s.body}>
          <Text style={s.date}>{formatDate(event.startsAt, event.venue.timezone).toUpperCase()}</Text>
          <Text style={s.name} numberOfLines={2}>{event.name}</Text>
          <Text style={s.meta} numberOfLines={1}>{event.venue.name} · {cityLabel(event.venue)}</Text>
          {event.hostedBy ? <Text style={s.meta} numberOfLines={1}>{event.hostedBy}</Text> : null}
        </View>
      </Pressable>
    </Link>
  )
}

const s = StyleSheet.create({
  card: { width: 220, backgroundColor: colors.card, borderRadius: radius.card, overflow: 'hidden', marginRight: 14 },
  wide: { width: '100%', marginRight: 0, marginBottom: 14 },
  img: { width: '100%', aspectRatio: 1, backgroundColor: colors.surface },
  body: { padding: 12, gap: 4 },
  date: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 13 },
})
