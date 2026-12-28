import { useAuth, useUser } from '@clerk/clerk-expo'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import * as Updates from 'expo-updates'
import * as WebBrowser from 'expo-web-browser'
import { useEffect } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SITE_URL } from '@/lib/api'
import { clearTickets } from '@/lib/offline'
import { colors, radius } from '@/lib/theme'

/** Opened from the gear on Profile: legal pages, sign out, delete account and the app version. */
export default function Settings() {
  const { isSignedIn, signOut } = useAuth()
  const { user } = useUser()
  const insets = useSafeAreaInsets()

  // After signing out or deleting the account, go back to Profile, which shows the sign-in message.
  useEffect(() => {
    if (isSignedIn !== false) return
    if (router.canGoBack()) router.back()
    else router.replace('/(tabs)/profile')
  }, [isSignedIn])

  const logout = async () => { await clearTickets(); await signOut() }
  const remove = () => Alert.alert('Delete account?', 'This permanently deletes your LoveNRnB account. Tickets you hold may no longer be accessible.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      try { await user?.delete(); await clearTickets() } catch { Alert.alert('Could not delete account', 'Please contact support@lovenrnb.com.') }
    } },
  ])
  const legal = (path: string) => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)

  if (!isSignedIn) return <View style={s.root} />

  return (
    <ScrollView style={s.root} contentContainerStyle={{ padding: 20, gap: 10, paddingBottom: insets.bottom + 48 }}>
      <Text style={s.heading}>LEGAL</Text>
      <View style={s.card}>
        <Row label="Terms" onPress={() => legal('/terms')} />
        <Row label="Privacy policy" onPress={() => legal('/privacy-policy')} divider />
        <Row label="Refund policy" onPress={() => legal('/refund-policy')} divider />
      </View>

      <Text style={[s.heading, { marginTop: 14 }]}>ACCOUNT</Text>
      <View style={s.card}>
        <Row label="Sign out" onPress={logout} />
        <Row label="Delete account" onPress={remove} divider danger />
      </View>

      <Text style={s.version}>
        {`Channel: ${Updates.channel ?? 'none'}\nUpdate: ${Updates.updateId ?? 'built-in'}\nRuntime: ${Updates.runtimeVersion ?? 'unknown'}`}
      </Text>
    </ScrollView>
  )
}

function Row({ label, onPress, divider, danger }: { label: string; onPress: () => void; divider?: boolean; danger?: boolean }) {
  return (
    <Pressable style={[s.row, divider && s.divider]} onPress={onPress} accessibilityRole="button">
      <Text style={[s.rowText, danger && { color: colors.red }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  heading: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1.4, paddingHorizontal: 4 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#3a3a3a' },
  rowText: { color: colors.text, fontSize: 16 },
  version: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 20 },
})
