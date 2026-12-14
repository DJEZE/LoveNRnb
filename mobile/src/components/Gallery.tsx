import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useEffect, useState } from 'react'
import { FlatList, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View, type StyleProp } from 'react-native'
import type { ImageStyle } from 'expo-image'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '@/lib/theme'

export type Photo = { src: string; caption?: string }

/** Photo with a placeholder while loading, and one automatic retry if it fails. Failing URLs are logged. */
function RetryImage({ uri, style, contentFit }: { uri: string; style: StyleProp<ImageStyle>; contentFit: 'cover' | 'contain' }) {
  const [attempt, setAttempt] = useState(0)
  return (
    <Image
      key={attempt}
      source={{ uri: attempt === 0 ? uri : `${uri}${uri.includes('?') ? '&' : '?'}retry=${attempt}` }}
      style={[{ backgroundColor: colors.surface }, style]}
      contentFit={contentFit}
      transition={150}
      placeholder={{ blurhash: 'L00000fQfQfQfQfQfQfQfQfQfQfQ' }}
      onError={() => {
        console.warn(`[gallery] image failed to load: ${uri}`)
        if (attempt < 2) setTimeout(() => setAttempt((n) => n + 1), 1200 * (attempt + 1))
      }}
    />
  )
}

/** Full-screen swipeable viewer. Pass the index to start on; null closes it. */
export function PhotoViewer({ photos, index, onClose }: { photos: Photo[]; index: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [current, setCurrent] = useState(index ?? 0)
  useEffect(() => { setCurrent(index ?? 0) }, [index])
  if (index === null) return null
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.viewer}>
        <FlatList
          data={photos}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(p) => p.src}
          onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <Pressable onPress={onClose} style={{ width, height }}>
              <RetryImage uri={item.src} style={{ width, height }} contentFit="contain" />
            </Pressable>
          )}
        />
        <Pressable style={[s.close, { top: insets.top + 8 }]} onPress={onClose} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <View style={[s.footer, { bottom: insets.bottom + 16 }]}>
          {photos[current]?.caption ? <Text style={s.caption}>{photos[current]!.caption}</Text> : null}
          {photos.length > 1 ? <Text style={s.count}>{current + 1} / {photos.length}</Text> : null}
        </View>
      </View>
    </Modal>
  )
}

/** Two-column photo grid; tap a photo to open the swipeable full-screen viewer. */
export function PhotoGrid({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <>
      <View style={s.grid}>
        {photos.map((p, i) => (
          <Pressable key={p.src} style={s.tile} onPress={() => setOpen(i)} accessibilityLabel={p.caption ?? `Photo ${i + 1}`}>
            <RetryImage uri={p.src} style={StyleSheet.absoluteFill as ImageStyle} contentFit="cover" />
            {p.caption ? <View style={s.shade}><Text style={s.tileCaption} numberOfLines={2}>{p.caption}</Text></View> : null}
          </Pressable>
        ))}
      </View>
      <PhotoViewer photos={photos} index={open} onClose={() => setOpen(null)} />
    </>
  )
}

const s = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: '#000' },
  close: { position: 'absolute', right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 20, right: 20, alignItems: 'center', gap: 6 },
  caption: { color: colors.text, fontSize: 14, textAlign: 'center' },
  count: { color: colors.muted, fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { width: '48.5%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, backgroundColor: 'rgba(0,0,0,0.55)' },
  tileCaption: { color: colors.text, fontSize: 11, fontWeight: '600' },
})
