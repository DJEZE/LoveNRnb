import { Image } from 'expo-image'
import { router, useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { PhotoGrid } from '@/components/Gallery'
import { EventCard } from '@/components/EventCard'
import { SITE_URL, api, type BrandBlock, type BrandPage, type CqSession } from '@/lib/api'
import { colors, radius } from '@/lib/theme'

// Everything on this screen (copy, lineup, gallery, events) comes from GET /api/mobile/brands/[key].
export default function BrandScreen() {
  const { key } = useLocalSearchParams<{ key: string }>()
  const [page, setPage] = useState<BrandPage | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    api.brand(key).then(setPage).catch(() => setError(true))
  }, [key])

  if (error) return <View style={s.center}><Text style={s.muted}>Could not load this page. Check your connection.</Text></View>
  if (!page) return <View style={s.center}><ActivityIndicator color={colors.text} /></View>
  const { brand, events, markets, videos, moreVideos } = page

  return (
    <ScrollView style={s.root} contentContainerStyle={s.pad}>
      <Text style={s.kicker}>{brand.tagline.toUpperCase()}</Text>
      <Text style={s.name}>{brand.name}</Text>
      <Text style={s.headline}>{brand.headline}</Text>
      {brand.heroImage ? (isLogo(brand.heroImage)
        ? <LogoImage uri={brand.heroImage} style={{ marginTop: 6 }} />
        : <Image source={{ uri: brand.heroImage }} style={s.hero} contentFit="cover" />) : null}
      <Text style={s.about}>{brand.intro}</Text>

      <Text style={s.h}>Upcoming</Text>
      {events.length === 0 ? <Text style={s.muted}>No upcoming dates right now. Check back soon.</Text> : (
        <View>{(brand.key === 'live' ? events.slice(0, 3) : events).map((e) => <EventCard key={e.slug} event={e} wide />)}</View>
      )}
      {brand.key === 'live' && events.length > 3 ? (
        <Pressable
          style={({ pressed }) => [s.seeMore, pressed && { opacity: 0.7 }]}
          onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/events`)}
          accessibilityRole="link"
        >
          <Text style={s.seeMoreText}>See more events</Text>
        </Pressable>
      ) : null}

      {markets.length > 0 ? (
        <View style={s.section}>
          <Text style={s.kickerSm}>2027 TOUR</Text>
          <Text style={s.h2}>Hitting the Road.</Text>
          {markets.slice(0, 3).map((m) => (
            <Pressable
              key={`${m.city}-${m.dateLabel}`}
              disabled={!m.slug}
              onPress={() => m.slug && router.push({ pathname: '/event/[slug]', params: { slug: m.slug } })}
              style={({ pressed }) => [s.card, pressed && m.slug ? { opacity: 0.7 } : null]}
            >
              <Text style={s.kickerSm}>{m.state} · {m.dateLabel}</Text>
              <Text style={s.cardTitle}>{m.city}</Text>
              <Text style={s.body}>{m.description}</Text>
              {m.slug ? <Text style={s.value}>Get Tickets</Text> : null}
            </Pressable>
          ))}
          <Pressable
            style={({ pressed }) => [s.seeMore, pressed && { opacity: 0.7 }]}
            onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/events`)}
            accessibilityRole="link"
          >
            <Text style={s.seeMoreText}>See more events</Text>
          </Pressable>
          <Text style={s.muted}>Venues and special guests to be announced · Be the first to know</Text>
        </View>
      ) : null}

      {brand.blocks.map((b) => <Block key={b.id} b={b} />)}

      {videos.length > 0 ? (
        <View style={s.section}>
          <Text style={s.kickerSm}>SESSIONS</Text>
          {videos.map((v) => <SessionRow key={v.id} v={v} />)}
        </View>
      ) : null}

      {moreVideos.length > 0 ? (
        <View style={s.section}>
          <Text style={s.h2}>More Sessions</Text>
          {moreVideos.map((v) => <SessionRow key={v.id} v={v} />)}
        </View>
      ) : null}
    </ScrollView>
  )
}

function SessionRow({ v }: { v: CqSession }) {
  return (
    <Pressable
      style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}
      onPress={() => WebBrowser.openBrowserAsync(`https://www.youtube.com/watch?v=${v.youtubeId}`)}
      accessibilityRole="button"
      accessibilityLabel={v.artistName ?? v.title}
    >
      {v.thumbnailUrl ? <Image source={{ uri: v.thumbnailUrl }} style={s.video} contentFit="cover" /> : null}
      {v.genre ? <Text style={s.kickerSm}>{v.genre.toUpperCase()}</Text> : null}
      <Text style={s.cardTitle}>{v.artistName ?? v.title}</Text>
      {v.artistName ? <Text style={s.muted}>{v.title}</Text> : null}
      {v.viewCount ? <Text style={s.muted}>{v.viewCount >= 1000 ? `${(v.viewCount / 1000).toFixed(1)}k` : v.viewCount} views</Text> : null}
    </Pressable>
  )
}

function Block({ b }: { b: BrandBlock }) {
  return (
    <View style={s.section}>
      {b.kicker ? <Text style={s.kickerSm}>{b.kicker.toUpperCase()}</Text> : null}
      {b.title ? <Text style={s.h2}>{b.title}</Text> : null}
      {b.chips?.length ? (
        <View style={s.chips}>{b.chips.map((c) => <View key={c} style={s.chip}><Text style={s.chipText}>{c}</Text></View>)}</View>
      ) : null}
      {b.paragraphs?.map((p, i) => <Text key={i} style={s.body}>{p}</Text>)}
      {b.metrics ? (
        <View style={s.metrics}>
          {b.metrics.map((m) => (
            <View key={m.label} style={s.metric}>
              <Text style={s.metricValue}>{m.value}</Text>
              <Text style={s.metricLabel}>{m.label.toUpperCase()}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {b.items?.map((it) => (
        <View key={it.label} style={s.card}>
          {it.badge ? <Text style={s.kickerSm}>{it.badge.toUpperCase()}</Text> : null}
          <Text style={s.cardTitle}>{it.label}</Text>
          {it.value ? <Text style={s.value}>{it.value}</Text> : null}
          {it.sub ? <Text style={s.body}>{it.sub}</Text> : null}
        </View>
      ))}
      {/* Logos and lone images are shown whole at their real aspect ratio; groups of photos use the grid. */}
      {b.images?.filter((src) => isLogo(src) || b.images!.length === 1).map((src) => <LogoImage key={src} uri={src} />)}
      {b.images && b.images.length > 1 && b.images.some((src) => !isLogo(src)) ? <PhotoGrid photos={b.images.filter((src) => !isLogo(src)).map((src) => ({ src }))} /> : null}
      {b.gallery?.length ? <PhotoGrid photos={b.gallery} /> : null}
    </View>
  )
}

/** Logo files (e.g. sxsw-logo.png) are shown whole: full width, box sized to the logo's real aspect ratio. */
const isLogo = (url: string) => /logo/i.test(url.split('?')[0] ?? '')

function LogoImage({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  const [ratio, setRatio] = useState(1)
  return (
    <View style={[s.logoBox, style]}>
      <Image
        source={{ uri }}
        style={{ width: '100%', aspectRatio: ratio }}
        contentFit="contain"
        onLoad={(e) => { if (e.source.width > 0 && e.source.height > 0) setRatio(e.source.width / e.source.height) }}
        onError={(e) => console.warn(`[brand] logo failed to load: ${uri} (${e?.error ?? 'unknown error'})`)}
      />
    </View>
  )
}

const s = StyleSheet.create({
  seeMore: { alignSelf: 'flex-start', backgroundColor: colors.border, borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 18 },
  seeMoreText: { color: colors.text, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  logoBox: { width: '100%', borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.surface, padding: 16 },
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  pad: { padding: 20, paddingTop: 110, paddingBottom: 48, gap: 10 },
  kicker: { color: colors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 },
  kickerSm: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  name: { color: colors.text, fontSize: 32, fontWeight: '800' },
  headline: { color: colors.text, fontSize: 20, fontWeight: '700' },
  hero: { width: '100%', aspectRatio: 1.5, borderRadius: radius.card, backgroundColor: colors.surface, marginTop: 6 },
  about: { color: '#ddd', fontSize: 16, lineHeight: 23, marginBottom: 12 },
  h: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 8 },
  h2: { color: colors.text, fontSize: 24, fontWeight: '800' },
  muted: { color: colors.muted },
  section: { marginTop: 24, gap: 10 },
  body: { color: '#ddd', fontSize: 15, lineHeight: 22 },
  value: { color: colors.gold, fontWeight: '600' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 6 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: colors.text, fontSize: 13 },
  metrics: { flexDirection: 'row', gap: 10 },
  metric: { flex: 1, backgroundColor: colors.card, borderRadius: radius.card, padding: 14, alignItems: 'center' },
  metricValue: { color: colors.gold, fontSize: 24, fontWeight: '800' },
  metricLabel: { color: colors.muted, fontSize: 10, letterSpacing: 1, textAlign: 'center', marginTop: 4 },
  video: { width: '100%', aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: colors.surface },
})
