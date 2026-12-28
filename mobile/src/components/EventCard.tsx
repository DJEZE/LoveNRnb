import { Image } from 'expo-image'
import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { cityLabel, formatDate, type AppEvent } from '@/lib/api'
import { colors, radius } from '@/lib/theme'

export function EventCard({ event, wide }: { event: AppEvent; wide?: boolean }) {
  return (
    // Not <Link asChild>: it drops a style given as a function, so the card lost its width and the image filled the screen.
    <Pressable
      accessibilityRole="link"
      onPress={() => router.navigate({ pathname: '/event/[slug]', params: { slug: event.slug } })}
      style={({ pressed }) => [s.card, wide && s.wide, pressed && { opacity: 0.7 }]}
    >
      <Image source={event.imageUrl ? { uri: event.imageUrl } : undefined} style={[s.img, wide && s.wideImg]} contentFit="cover" transition={150} />
      <View style={s.body}>
        <Text style={s.date}>{formatDate(event.startsAt, event.venue.timezone).toUpperCase()}</Text>
        <Text style={s.name} numberOfLines={2}>{event.name}</Text>
        <Text style={s.meta} numberOfLines={1}>{event.venue.name} · {cityLabel(event.venue)}</Text>
        {event.hostedBy ? <Text style={s.meta} numberOfLines={1}>{event.hostedBy}</Text> : null}
      </View>
    </Pressable>
  )
}

const s = StyleSheet.create({
  card: { width: 220, alignSelf: 'flex-start', backgroundColor: colors.card, borderRadius: radius.card, overflow: 'hidden', marginRight: 14 },
  wide: { width: '100%', marginRight: 0, marginBottom: 14 },
  img: { width: 220, height: 220, overflow: 'hidden', backgroundColor: colors.surface },
  wideImg: { width: '100%' },
  body: { padding: 12, gap: 4 },
  date: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 13 },
})
