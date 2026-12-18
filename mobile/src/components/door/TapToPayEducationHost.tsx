import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { onEducationFallback } from '@/lib/tapToPayEducation'
import { colors, radius } from '@/lib/theme'

const SECTIONS = [
  {
    title: 'Contactless cards',
    body: 'Ask the customer to hold their contactless card flat against the top back of your iPhone, near the camera, until the screen confirms. They do not need to insert or swipe it.',
  },
  {
    title: 'Apple Pay and digital wallets',
    body: 'Customers can pay with Apple Pay, Google Pay or another wallet. Ask them to wake their phone or watch, then hold it near the top back of your iPhone until the screen confirms.',
  },
  {
    title: 'PIN entry',
    body: 'Some cards ask for a PIN. Your iPhone shows a private PIN pad. Hand the customer the iPhone or let them reach the screen, and they enter the PIN themselves. Never ask for or see a PIN.',
  },
]

/** The in-app "how to use Tap to Pay on iPhone" screen, used on iOS before 18. Mounted once in the root layout. */
export function TapToPayEducationHost() {
  const [open, setOpen] = useState(false)
  useEffect(() => onEducationFallback(() => setOpen(true)), [])
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={s.root}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
          <Text style={s.kicker}>TAP TO PAY ON IPHONE</Text>
          <Text style={s.title}>How to accept contactless payments</Text>
          {SECTIONS.map((section) => (
            <View key={section.title} style={s.card}>
              <Text style={s.h}>{section.title}</Text>
              <Text style={s.body}>{section.body}</Text>
            </View>
          ))}
        </ScrollView>
        <View style={{ padding: 20 }}>
          <Pressable style={s.btn} onPress={() => setOpen(false)}><Text style={s.btnText}>Got it</Text></Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  kicker: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 8 },
  h: { color: colors.text, fontWeight: '800', fontSize: 18 },
  body: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
})
