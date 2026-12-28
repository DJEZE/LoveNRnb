import { useUser } from '@clerk/clerk-expo'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { router, usePathname } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { useStaffRole } from '@/lib/staff'
import { TAP_TO_PAY_ENABLED, useTapToPay } from '@/lib/tap-to-pay'
import { EDUCATION_SHOWN_KEY, awarenessDismissedKey } from '@/lib/tap-to-pay-errors'
import { holdEducationForIntro, presentTapToPayEducation, releaseEducation } from '@/lib/tapToPayEducation'
import { colors, radius } from '@/lib/theme'

const POINTS = [
  { title: 'Contactless cards', body: 'The customer holds their card near the top of your iPhone.' },
  { title: 'Apple Pay and digital wallets', body: 'They hold their iPhone, Apple Watch or other phone near yours.' },
  { title: 'No reader needed', body: 'Sell tickets at the door with just this iPhone, in Door mode.' },
]

/**
 * One-time, full-screen "Tap to Pay on iPhone is here" for admins and door staff, right after sign-in or launch.
 * Fans never see it. Closing it any way is remembered per user on this phone.
 */
export function TapToPayIntro() {
  const { user } = useUser()
  const role = useStaffRole()
  const tap = useTapToPay()
  const path = usePathname()
  const [due, setDue] = useState(false)
  const [open, setOpen] = useState(false)
  const next = useRef<(() => void | Promise<void>) | null>(null)
  const closing = useRef(false)
  const userId = user?.id
  const staff = TAP_TO_PAY_ENABLED && Platform.OS === 'ios' && (role === 'admin' || role === 'door_staff')

  useEffect(() => {
    if (!staff || !userId) { setDue(false); setOpen(false); return }
    let alive = true
    holdEducationForIntro()
    AsyncStorage.getItem(awarenessDismissedKey(userId)).catch(() => null).then((v) => {
      if (!alive) return
      if (v === '1') releaseEducation()
      else setDue(true)
    })
    return () => { alive = false }
  }, [staff, userId])

  // iOS cannot open this over the sign-in or checkout sheet, so wait for those to finish closing.
  const sheetOpen = path.startsWith('/sign-in') || path.startsWith('/checkout')
  useEffect(() => {
    if (!due || sheetOpen) return
    const timer = setTimeout(() => { closing.current = false; setOpen(true); setDue(false) }, 800)
    return () => clearTimeout(timer)
  }, [due, sheetOpen])

  // Runs once the screen is fully gone, so the next screen or Apple's sheet can open.
  const finish = async () => {
    if (!closing.current) return
    closing.current = false
    const go = next.current
    next.current = null
    try { await go?.() } finally { releaseEducation() }
  }
  const close = (then: (() => void | Promise<void>) | null) => {
    if (closing.current) return
    closing.current = true
    next.current = then
    if (userId) AsyncStorage.setItem(awarenessDismissedKey(userId), '1').catch(() => {})
    setOpen(false)
    setTimeout(() => { void finish() }, 1000) // In case iOS does not report the close.
  }

  const setUp = () => { router.push('/door'); void tap.connect() } // Door mode shows setup progress and any problem.
  const learn = async () => {
    await AsyncStorage.setItem(EDUCATION_SHOWN_KEY, '1').catch(() => {})
    await presentTapToPayEducation()
  }
  const needsSetup = role === 'admin' && tap.status !== 'ready'

  return (
    <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => close(null)} onDismiss={() => { void finish() }}>
      <SafeAreaProvider>
        <SafeAreaView style={s.root}>
          <ScrollView contentContainerStyle={s.content}>
            <Text style={s.kicker}>FOR LOVENRNB STAFF</Text>
            <Text style={s.title}>Tap to Pay on iPhone is here</Text>
            <Text style={s.body}>Accept contactless cards, Apple Pay and other digital wallets at the door with just your iPhone.</Text>
            {POINTS.map((p) => (
              <View key={p.title} style={s.card}>
                <Text style={s.h}>{p.title}</Text>
                <Text style={s.body}>{p.body}</Text>
              </View>
            ))}
            {role === 'door_staff' && tap.status === 'needs_terms' ? <Text style={s.body}>{tap.message}</Text> : null}
          </ScrollView>
          <View style={s.actions}>
            {needsSetup ? (
              <Pressable style={s.btn} onPress={() => close(setUp)}><Text style={s.btnText}>Set up Tap to Pay on iPhone</Text></Pressable>
            ) : (
              <>
                <Pressable style={s.btn} onPress={() => close(learn)}><Text style={s.btnText}>How to use Tap to Pay</Text></Pressable>
                <Pressable style={s.btnGhost} onPress={() => close(() => router.push('/door'))}><Text style={s.btnText}>Open Door Mode</Text></Pressable>
              </>
            )}
            <Pressable style={s.notNow} onPress={() => close(null)}><Text style={s.notNowText}>Not now</Text></Pressable>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 14 },
  kicker: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 8 },
  h: { color: colors.text, fontWeight: '800', fontSize: 18 },
  body: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  actions: { padding: 20, gap: 10 },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 14, alignItems: 'center' },
  btnGhost: { backgroundColor: colors.surface, borderRadius: radius.button, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  notNow: { paddingVertical: 10, alignItems: 'center' },
  notNowText: { color: colors.muted, fontWeight: '600', fontSize: 15 },
})
