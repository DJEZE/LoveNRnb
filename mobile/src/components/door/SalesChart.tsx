import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { colors } from '@/lib/theme'

const HEIGHT = 130
const TOP = 26
const BOTTOM = 8

/** Tickets sold per day as one simple line. An empty week is a flat line at zero. */
export function SalesChart({ days, width }: { days: { day: string; ticketsSold: number }[]; width: number }) {
  const max = Math.max(1, ...days.map((d) => d.ticketsSold))
  const column = width / Math.max(1, days.length)
  const points = days.map((d, i) => ({ ...d, x: column * (i + 0.5), y: TOP + (1 - d.ticketsSold / max) * (HEIGHT - TOP - BOTTOM) }))
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  return (
    <View accessible accessibilityLabel={`Tickets sold, last 7 days: ${days.map((d) => `${label(d.day)}, ${d.ticketsSold}`).join('; ')}`}>
      <Svg width={width} height={HEIGHT}>
        <Line x1={0} x2={width} y1={HEIGHT - BOTTOM} y2={HEIGHT - BOTTOM} stroke="#3a3a3a" strokeWidth={1} />
        <Path d={path} stroke="#fff" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        {points.map((p) => <Circle key={p.day} cx={p.x} cy={p.y} r={3.5} fill="#fff" />)}
      </Svg>
      {points.map((p) => (p.ticketsSold > 0 ? <Text key={p.day} style={[s.value, { left: p.x - column / 2, top: p.y - 22, width: column }]} numberOfLines={1}>{p.ticketsSold.toLocaleString('en-US')}</Text> : null))}
      <View style={{ flexDirection: 'row' }}>
        {days.map((d) => <Text key={d.day} style={[s.day, { width: column }]} numberOfLines={1}>{label(d.day)}</Text>)}
      </View>
    </View>
  )
}

const label = (day: string) => day.slice(5).replace('-', '/')

const s = StyleSheet.create({
  value: { position: 'absolute', textAlign: 'center', color: colors.text, fontSize: 11, fontWeight: '700' },
  day: { textAlign: 'center', color: colors.muted, fontSize: 11, marginTop: 4 },
})
