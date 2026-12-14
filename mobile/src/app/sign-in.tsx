import { useSignIn, useSignUp, useSSO } from '@clerk/clerk-expo'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors, radius } from '@/lib/theme'

WebBrowser.maybeCompleteAuthSession()

type Mode = 'in' | 'up' | 'verify'

export default function SignInScreen() {
  const { signIn, setActive: setActiveIn, isLoaded: inLoaded } = useSignIn()
  const { signUp, setActive: setActiveUp, isLoaded: upLoaded } = useSignUp()
  const { startSSOFlow } = useSSO()
  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) {
      const msg = (e as { errors?: { longMessage?: string; message?: string }[] }).errors?.[0]
      setErr(msg?.longMessage ?? msg?.message ?? 'Something went wrong. Try again.')
    } finally { setBusy(false) }
  }

  const submitIn = () => run(async () => {
    if (!inLoaded) return
    const res = await signIn.create({ identifier: email.trim(), password })
    if (res.status === 'complete') { await setActiveIn({ session: res.createdSessionId }); router.back() }
    else setErr('Additional verification is required. Please sign in on lovenrnb.com first.')
  })
  const submitUp = () => run(async () => {
    if (!upLoaded) return
    await signUp.create({ emailAddress: email.trim(), password })
    await signUp.prepareEmailAddressVerification({ strategy: 'email_code' })
    setMode('verify')
  })
  const verify = () => run(async () => {
    if (!upLoaded) return
    const res = await signUp.attemptEmailAddressVerification({ code: code.trim() })
    if (res.status === 'complete') { await setActiveUp({ session: res.createdSessionId }); router.back() }
  })
  const google = () => run(async () => {
    const { createdSessionId, setActive } = await startSSOFlow({ strategy: 'oauth_google' })
    if (createdSessionId && setActive) { await setActive({ session: createdSessionId }); router.back() }
  })

  return (
    <SafeAreaView style={s.root}>
      <View style={s.form}>
        <Text style={s.title}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Verify email'}</Text>
        {mode === 'verify' ? (
          <TextInput style={s.input} value={code} onChangeText={setCode} placeholder="6-digit code" placeholderTextColor={colors.muted} keyboardType="number-pad" />
        ) : (
          <>
            <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={colors.muted} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
            <TextInput style={s.input} value={password} onChangeText={setPassword} placeholder="Password" placeholderTextColor={colors.muted} secureTextEntry autoComplete="password" />
          </>
        )}
        {!!err && <Text style={s.err}>{err}</Text>}
        <Pressable style={s.btn} disabled={busy} onPress={mode === 'in' ? submitIn : mode === 'up' ? submitUp : verify}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Continue' : 'Verify'}</Text>}
        </Pressable>
        {mode !== 'verify' && (
          <>
            <Pressable style={s.alt} onPress={google}><Text style={s.altText}>Continue with Google</Text></Pressable>
            <Pressable onPress={() => setMode(mode === 'in' ? 'up' : 'in')}>
              <Text style={s.switch}>{mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}</Text>
            </Pressable>
          </>
        )}
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  form: { padding: 24, gap: 14, marginTop: 24 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800', marginBottom: 8 },
  input: { backgroundColor: colors.card, color: colors.text, borderRadius: radius.button, padding: 16, fontSize: 16 },
  err: { color: '#ff6b6b' },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 16, alignItems: 'center' },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  alt: { borderColor: colors.border, borderWidth: 1, borderRadius: radius.button, paddingVertical: 14, alignItems: 'center' },
  altText: { color: colors.text, fontWeight: '600' },
  switch: { color: colors.gold, textAlign: 'center', marginTop: 8 },
})
