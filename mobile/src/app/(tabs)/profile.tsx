import { useAuth, useUser } from '@clerk/clerk-expo'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useCallback, useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SignedOut } from '@/components/SignedOut'
import { SITE_URL, api, type Customer } from '@/lib/api'
import { useTokenGetter } from '@/lib/auth'
import { clearTickets } from '@/lib/offline'
import { colors, radius } from '@/lib/theme'

export default function Profile() {
  const { isSignedIn, signOut } = useAuth()
  const { user } = useUser()
  const getToken = useTokenGetter()
  const [me, setMe] = useState<Customer | null>(null)

  const load = useCallback(async () => { try { setMe(await api.me(getToken)) } catch {} }, [getToken])
  useEffect(() => { if (isSignedIn) void load() }, [isSignedIn, load])

  if (!isSignedIn) return <SafeAreaView style={s.root}><SignedOut message="Sign in to manage your profile." /></SafeAreaView>

  const toggle = async (key: 'marketingEmail' | 'marketingSms', value: boolean) => {
    setMe((m) => (m ? { ...m, [key]: value } : m))
    try { await api.patchMe(getToken, { [key]: value }) } catch { void load() }
  }
  const logout = async () => { await clearTickets(); await signOut() }
  const remove = () => Alert.alert('Delete account?', 'This permanently deletes your LoveNRnB account. Tickets you hold may no longer be accessible.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      try { await user?.delete(); await clearTickets() } catch { Alert.alert('Could not delete account', 'Please contact support@lovenrnb.com.') }
    } },
  ])
  const web = (path: string) => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Text style={s.title}>Profile</Text>
        <View style={s.card}>
          <Text style={s.name}>{me?.name || user?.fullName || 'LoveNRnB member'}</Text>
          <Text style={s.muted}>{me?.email || user?.primaryEmailAddress?.emailAddress}</Text>
          {!!me?.phone && <Text style={s.muted}>{me.phone}</Text>}
        </View>
        {me && (
          <View style={s.card}>
            <Text style={s.h}>Notifications</Text>
            <View style={s.row}><Text style={s.label}>Email updates</Text><Switch value={me.marketingEmail} onValueChange={(v) => toggle('marketingEmail', v)} /></View>
            <View style={s.row}><Text style={s.label}>Text updates</Text><Switch value={me.marketingSms} onValueChange={(v) => toggle('marketingSms', v)} /></View>
          </View>
        )}
        <Pressable style={s.link} onPress={() => router.push('/orders')}><Text style={s.label}>Order history</Text></Pressable>
        <Pressable style={s.link} onPress={() => web('/privacy-policy')}><Text style={s.label}>Privacy policy</Text></Pressable>
        <Pressable style={s.link} onPress={() => web('/terms')}><Text style={s.label}>Terms</Text></Pressable>
        <Pressable style={s.link} onPress={logout}><Text style={s.label}>Sign out</Text></Pressable>
        <Pressable style={s.link} onPress={remove}><Text style={[s.label, { color: colors.red }]}>Delete account</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 8 },
  name: { color: colors.text, fontSize: 20, fontWeight: '800' },
  muted: { color: colors.muted },
  h: { color: colors.text, fontWeight: '800', fontSize: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { color: colors.text, fontSize: 16 },
  link: { backgroundColor: colors.card, borderRadius: radius.button, padding: 16 },
})
