import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { TAP_TO_PAY_ENABLED, useTapToPay } from '@/lib/tap-to-pay'
import { progressPercent } from '@/lib/tap-to-pay-errors'
import { presentTapToPayEducation } from '@/lib/tapToPayEducation'
import { useStaffRole } from '@/lib/staff'
import { colors, radius } from '@/lib/theme'

/** Progress while the phone's Tap to Pay software installs, or "Initializing Tap to Pay…" while it connects. */
export function TapToPayProgress() {
  const { status, progress, message } = useTapToPay()
  if (status !== 'initializing' && status !== 'installing') return null
  return (
    <View style={s.progressBox}>
      <View style={s.row}>
        <ActivityIndicator color={colors.text} />
        <Text style={s.muted}>{status === 'installing' ? `${message} ${progressPercent(progress)}%` : message || 'Initializing Tap to Pay…'}</Text>
      </View>
      {status === 'installing' ? (
        <View style={s.track}><View style={[s.fill, { width: `${progressPercent(progress)}%` }]} /></View>
      ) : null}
    </View>
  )
}

/**
 * Staff-only rows: set up Tap to Pay outside of checkout, and reopen "How to use Tap to Pay on iPhone" any time.
 * Hidden for fans, and when this build has Tap to Pay turned off.
 */
export function TapToPaySetup() {
  const role = useStaffRole()
  const tap = useTapToPay()
  if (!TAP_TO_PAY_ENABLED || role !== 'admin') return null
  const ready = tap.status === 'ready'
  const working = tap.status === 'initializing' || tap.status === 'installing'
  return (
    <View style={{ gap: 12 }}>
      <Pressable style={s.link} disabled={working} onPress={() => { void tap.connect() }}>
        <Text style={s.rowText}>{ready ? 'Tap to Pay on iPhone is ready ✓' : 'Set up Tap to Pay on iPhone'}</Text>
      </Pressable>
      <TapToPayProgress />
      {(tap.status === 'unsupported' || tap.status === 'needs_terms' || tap.status === 'error') && tap.message ? (
        <Text style={s.muted}>{tap.message}</Text>
      ) : null}
      <Pressable style={s.link} onPress={() => { void presentTapToPayEducation() }}>
        <Text style={s.rowText}>How to use Tap to Pay on iPhone</Text>
      </Pressable>
    </View>
  )
}

const s = StyleSheet.create({
  link: { backgroundColor: colors.card, borderRadius: radius.button, padding: 16 },
  rowText: { color: colors.text, fontSize: 16 },
  muted: { color: colors.muted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressBox: { gap: 8 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surface, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.gold },
})
