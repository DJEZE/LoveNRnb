import { useAuth, useUser } from '@clerk/clerk-expo'
import * as ImagePicker from 'expo-image-picker'
import * as Updates from 'expo-updates'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Avatar } from '@/components/Avatar'
import { SignedOut } from '@/components/SignedOut'
import { SITE_URL, api, type Customer } from '@/lib/api'
import { TapToPaySetup } from '@/components/door/TapToPaySetup'
import { TAP_TO_PAY_ENABLED, useTapToPay } from '@/lib/tap-to-pay'
import { awarenessDismissedKey } from '@/lib/tap-to-pay-errors'
import { useStaffRole } from '@/lib/staff'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useTokenGetter } from '@/lib/auth'
import { clearTickets } from '@/lib/offline'
import { colors, radius } from '@/lib/theme'

// Mirrors the website account area: tickets, orders, saved, guest orders, profile details, preferences.
export default function Profile() {
  const { isSignedIn, signOut } = useAuth()
  const { user } = useUser()
  const getToken = useTokenGetter()
  const role = useStaffRole()
  const tapToPay = useTapToPay()
  const [awarenessHidden, setAwarenessHidden] = useState(true)
  const [portalBusy, setPortalBusy] = useState(false)
  const [me, setMe] = useState<Customer | null>(null)
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [birthday, setBirthday] = useState('')
  const [instagram, setInstagram] = useState('')
  const [tiktok, setTiktok] = useState('')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [claimEmail, setClaimEmail] = useState('')
  const [claimMsg, setClaimMsg] = useState('')

  const load = useCallback(async () => {
    try {
      const c = await api.me(getToken)
      setMe(c)
      if (c) { setBirthday(c.birthday ?? ''); setInstagram(c.instagram ?? ''); setTiktok(c.tiktok ?? '') }
    } catch {}
  }, [getToken])
  useEffect(() => { if (isSignedIn) void load() }, [isSignedIn, load])
  // One-time intro to Tap to Pay on iPhone for staff. Dismissal is remembered per user on this phone.
  useEffect(() => {
    if (!user?.id) return
    let alive = true
    AsyncStorage.getItem(awarenessDismissedKey(user.id)).then((v) => { if (alive) setAwarenessHidden(v === '1') }).catch(() => { if (alive) setAwarenessHidden(false) })
    return () => { alive = false }
  }, [user?.id])
  const dismissAwareness = () => {
    setAwarenessHidden(true)
    if (user?.id) AsyncStorage.setItem(awarenessDismissedKey(user.id), '1').catch(() => {})
  }
  useEffect(() => { if (user) { setFirst(user.firstName ?? ''); setLast(user.lastName ?? '') } }, [user])

  if (!isSignedIn) return <SafeAreaView style={s.root}><SignedOut message="Sign in to manage your profile." /></SafeAreaView>

  const save = async () => {
    setSaving(true)
    setStatus('')
    try {
      if (user && (first.trim() !== (user.firstName ?? '') || last.trim() !== (user.lastName ?? ''))) {
        await user.update({ firstName: first.trim(), lastName: last.trim() })
      }
      await api.patchMe(getToken, {
        birthday: birthday.trim() || null,
        instagram: instagram.trim() || null,
        tiktok: tiktok.trim() || null,
        ...(me?.marketingKnown === false ? {} : { marketingEmail: me?.marketingEmail, marketingSms: me?.marketingSms }),
        showOnGuestlist: me?.showOnGuestlist,
      })
      setStatus('Saved ✓')
      void load()
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  const changePhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) { Alert.alert('Photos', 'Allow photo access in Settings to choose a profile picture.'); return }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 })
    if (res.canceled || !res.assets[0]) return
    const asset = res.assets[0]
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) { Alert.alert('Photo', 'That photo is over 5 MB. Choose a smaller one.'); return }
    setPhotoBusy(true)
    try {
      await api.uploadPhoto(getToken, asset.uri, asset.mimeType ?? 'image/jpeg')
      await user?.reload()
      void load()
    } catch (e) {
      Alert.alert('Photo', e instanceof Error ? e.message : 'Could not upload that photo.')
    } finally {
      setPhotoBusy(false)
    }
  }
  const removePhoto = async () => {
    setPhotoBusy(true)
    try { await api.removePhoto(getToken); await user?.reload(); void load() } catch { Alert.alert('Photo', 'Could not remove that photo.') } finally { setPhotoBusy(false) }
  }

  const claim = async () => {
    setClaimMsg('')
    try { setClaimMsg((await api.claim(getToken, claimEmail.trim())).message) } catch { setClaimMsg('Could not check that email.') }
  }

  const logout = async () => { await clearTickets(); await signOut() }
  const remove = () => Alert.alert('Delete account?', 'This permanently deletes your LoveNRnB account. Tickets you hold may no longer be accessible.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      try { await user?.delete(); await clearTickets() } catch { Alert.alert('Could not delete account', 'Please contact support@lovenrnb.com.') }
    } },
  ])
  // One-time link (60 seconds) that signs the in-app browser into the website admin.
  const openAdminPortal = async () => {
    if (portalBusy) return
    setPortalBusy(true)
    try {
      const { url } = await api.adminHandoff(getToken)
      await WebBrowser.openBrowserAsync(url)
    } catch {
      Alert.alert('Admin portal', 'Could not open the admin portal. Try again.')
    } finally {
      setPortalBusy(false)
    }
  }
  const legal = (path: string) => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)
  const photoUrl = user?.hasImage ? user.imageUrl : null
  const set = (patch: Partial<Customer>) => setMe((m) => (m ? { ...m, ...patch } : m))

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Text style={s.kicker}>MY ACCOUNT</Text>
        <Text style={s.title}>Hey, {user?.firstName || 'there'}</Text>

        {TAP_TO_PAY_ENABLED && (role === 'admin' || role === 'door_staff') && !awarenessHidden && tapToPay.status !== 'ready' ? (
          <View style={s.card}>
            <Text style={s.h}>Tap to Pay on iPhone</Text>
            <Text style={s.muted}>Take card, Apple Pay and wallet payments at the door with just this iPhone. No reader needed. Set it up once and you are ready.</Text>
            <Pressable style={s.btn} onPress={() => { dismissAwareness(); void tapToPay.connect() }}><Text style={s.btnText}>Set up Tap to Pay on iPhone</Text></Pressable>
            <Pressable onPress={dismissAwareness}><Text style={[s.actionMuted, { textAlign: 'center' }]}>Not now</Text></Pressable>
          </View>
        ) : null}

        <View style={[s.card, { alignItems: 'center' }]}>
          <Pressable onPress={changePhoto} disabled={photoBusy}>
            <Avatar url={photoUrl} name={user?.fullName} email={user?.primaryEmailAddress?.emailAddress} size={88} />
          </Pressable>
          {photoBusy ? <ActivityIndicator color={colors.text} /> : (
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Pressable onPress={changePhoto}><Text style={s.action}>{photoUrl ? 'Change photo' : 'Add photo'}</Text></Pressable>
              {photoUrl ? <Pressable onPress={removePhoto}><Text style={s.actionMuted}>Remove</Text></Pressable> : null}
            </View>
          )}
          <Text style={s.muted}>{user?.primaryEmailAddress?.emailAddress}</Text>
          {!!me?.phone && <Text style={s.muted}>{me.phone}</Text>}
        </View>

        <View style={s.grid}>
          <Tile label="My Tickets" sub="Your digital tickets & QR codes" onPress={() => router.push('/(tabs)/tickets')} />
          <Tile label="Orders" sub="Receipts linked to this account" onPress={() => router.push('/orders')} />
          <Tile label="Saved events" sub="Events you bookmarked" onPress={() => router.push('/(tabs)/saved')} />
          <Tile label="Get tickets" sub="Browse upcoming events" onPress={() => router.push('/(tabs)/explore')} />
        </View>

        <View style={s.card}>
          <Text style={s.h}>Guest orders</Text>
          <Text style={s.muted}>Bought tickets with another email? Enter it and we’ll send a one-time code. Tickets bought with your verified account email already show up automatically.</Text>
          <TextInput style={s.input} value={claimEmail} onChangeText={setClaimEmail} placeholder="Purchase email" placeholderTextColor="#666" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <Pressable style={[s.btn, !claimEmail.trim() && { opacity: 0.4 }]} disabled={!claimEmail.trim()} onPress={claim}><Text style={s.btnText}>Find tickets</Text></Pressable>
          {claimMsg ? <Text style={s.muted}>{claimMsg}</Text> : null}
        </View>

        <View style={s.card}>
          <Text style={s.h}>My profile</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput style={[s.input, { flex: 1 }]} value={first} onChangeText={setFirst} placeholder="First name" placeholderTextColor="#666" />
            <TextInput style={[s.input, { flex: 1 }]} value={last} onChangeText={setLast} placeholder="Last name" placeholderTextColor="#666" />
          </View>
          <Text style={s.label}>Date of birth</Text>
          <TextInput style={s.input} value={birthday} onChangeText={setBirthday} placeholder="YYYY-MM-DD" placeholderTextColor="#666" keyboardType="numbers-and-punctuation" />
          <Text style={s.label}>Instagram</Text>
          <TextInput style={s.input} value={instagram} onChangeText={(v) => setInstagram(v.replace(/^@/, ''))} placeholder="@yourhandle" placeholderTextColor="#666" autoCapitalize="none" autoCorrect={false} />
          <Text style={s.label}>TikTok</Text>
          <TextInput style={s.input} value={tiktok} onChangeText={(v) => setTiktok(v.replace(/^@/, ''))} placeholder="@yourhandle" placeholderTextColor="#666" autoCapitalize="none" autoCorrect={false} />
          {me && me.marketingKnown !== false ? (
            <>
              <View style={s.row}><Text style={s.rowText}>Email updates</Text><Switch value={me.marketingEmail} onValueChange={(v) => set({ marketingEmail: v })} /></View>
              <View style={s.row}><Text style={s.rowText}>Text updates</Text><Switch value={me.marketingSms} onValueChange={(v) => set({ marketingSms: v })} /></View>
            </>
          ) : null}
          {me ? (
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowText}>Show me on event guestlists</Text>
                <Text style={s.muted}>Your first name, last initial, and photo if you have one.</Text>
              </View>
              <Switch value={me.showOnGuestlist} onValueChange={(v) => set({ showOnGuestlist: v })} />
            </View>
          ) : null}
          <Pressable style={[s.btn, saving && { opacity: 0.5 }]} disabled={saving} onPress={save}><Text style={s.btnText}>{saving ? 'Saving…' : 'Save'}</Text></Pressable>
          {status ? <Text style={s.muted}>{status}</Text> : null}
        </View>

        {role === 'admin' ? (
          <Pressable style={s.link} onPress={openAdminPortal} disabled={portalBusy}><Text style={s.rowText}>{portalBusy ? 'Opening…' : 'Admin portal'}</Text></Pressable>
        ) : null}
        {role === 'admin' || role === 'door_staff' ? (
          <Pressable style={s.link} onPress={() => router.push('/door')}><Text style={s.rowText}>Door mode</Text></Pressable>
        ) : null}
        <TapToPaySetup />
        <Pressable style={s.link} onPress={() => legal('/terms')}><Text style={s.rowText}>Terms</Text></Pressable>
        <Pressable style={s.link} onPress={() => legal('/privacy-policy')}><Text style={s.rowText}>Privacy policy</Text></Pressable>
        <Pressable style={s.link} onPress={() => legal('/refund-policy')}><Text style={s.rowText}>Refund policy</Text></Pressable>
        <Pressable style={s.link} onPress={logout}><Text style={s.rowText}>Sign out</Text></Pressable>
        <Pressable style={s.link} onPress={remove}><Text style={[s.rowText, { color: colors.red }]}>Delete account</Text></Pressable>
        <Text style={[s.muted, { textAlign: 'center' }]}>
          {`Channel: ${Updates.channel ?? 'none'}\nUpdate: ${Updates.updateId ?? 'built-in'}\nRuntime: ${Updates.runtimeVersion ?? 'unknown'}`}
        </Text>
      </ScrollView>
    </SafeAreaView>
  )
}

function Tile({ label, sub, onPress }: { label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable style={s.tile} onPress={onPress}>
      <Text style={s.tileLabel}>{label}</Text>
      <Text style={s.tileSub}>{sub}</Text>
    </Pressable>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  kicker: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 10 },
  h: { color: colors.text, fontWeight: '800', fontSize: 18 },
  muted: { color: colors.muted, fontSize: 13 },
  label: { color: colors.muted, fontSize: 12, marginTop: 2 },
  action: { color: colors.gold, fontWeight: '700' },
  actionMuted: { color: colors.muted, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { width: '48%', backgroundColor: colors.card, borderRadius: radius.card, padding: 14, gap: 4 },
  tileLabel: { color: colors.text, fontWeight: '800', fontSize: 16 },
  tileSub: { color: colors.muted, fontSize: 12 },
  input: { height: 46, backgroundColor: colors.surface, borderRadius: radius.button, paddingHorizontal: 14, color: colors.text, fontSize: 15 },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  rowText: { color: colors.text, fontSize: 16 },
  link: { backgroundColor: colors.card, borderRadius: radius.button, padding: 16 },
})
