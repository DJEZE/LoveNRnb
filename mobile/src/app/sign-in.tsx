import { useSignIn, useSignUp } from '@clerk/clerk-expo'
import { router } from 'expo-router'
import * as Crypto from 'expo-crypto'
import { useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors, radius } from '@/lib/theme'

type Mode = 'in' | 'up'

function randomPassword(): string {
  const hex = Array.from(Crypto.getRandomBytes(24), (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex}Aa1!`
}

function clerkMessage(e: unknown): string {
  const first = (e as { errors?: { longMessage?: string; message?: string }[] }).errors?.[0]
  return first?.longMessage ?? first?.message ?? 'Something went wrong. Try again.'
}

export default function SignInScreen() {
  const { signIn, setActive: activateIn, isLoaded: inLoaded } = useSignIn()
  const { signUp, setActive: activateUp, isLoaded: upLoaded } = useSignUp()
  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const flow = useRef<Mode>('in')

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await fn()
    } catch (e) {
      setErr(clerkMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const done = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))

  const sendCode = () => run(async () => {
    if (!inLoaded || !upLoaded) return
    const address = email.trim().toLowerCase()
    if (mode === 'in') {
      await signIn.create({ strategy: 'email_code', identifier: address })
    } else {
      await signUp.create({ emailAddress: address, password: randomPassword() })
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' })
    }
    flow.current = mode
    setSent(true)
  })

  const verify = () => run(async () => {
    if (!inLoaded || !upLoaded) return
    if (flow.current === 'in') {
      const res = await signIn.attemptFirstFactor({ strategy: 'email_code', code: code.trim() })
      if (res.status === 'complete') {
        await activateIn({ session: res.createdSessionId })
        done()
      } else {
        setErr('We could not finish signing you in. Try again.')
      }
    } else {
      const res = await signUp.attemptEmailAddressVerification({ code: code.trim() })
      if (res.status === 'complete') {
        await activateUp({ session: res.createdSessionId })
        done()
      } else {
        setErr('We could not finish creating your account. Try again.')
      }
    }
  })

  return (
    <SafeAreaView style={s.root}>
      <View style={s.form}>
        <Text style={s.title}>{sent ? 'Enter your code' : mode === 'in' ? 'Sign in' : 'Create account'}</Text>
        {sent ? (
          <>
            <Text style={s.help}>We emailed a 6-digit code to {email.trim()}.</Text>
            <TextInput
              style={s.input}
              value={code}
              onChangeText={setCode}
              placeholder="123456"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
            />
          </>
        ) : (
          <TextInput
            style={s.input}
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
          />
        )}
        {!!err && <Text style={s.err}>{err}</Text>}
        <Pressable style={[s.btn, busy && { opacity: 0.6 }]} disabled={busy} onPress={sent ? verify : sendCode}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>{sent ? 'Verify' : 'Email me a code'}</Text>}
        </Pressable>
        {sent ? (
          <Pressable onPress={() => { setSent(false); setCode(''); setErr('') }}>
            <Text style={s.switch}>Use a different email</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr('') }}>
            <Text style={s.switch}>{mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  form: { padding: 24, gap: 14, marginTop: 24 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800', marginBottom: 8 },
  help: { color: colors.muted, fontSize: 15 },
  input: { backgroundColor: colors.card, color: colors.text, borderRadius: radius.button, padding: 16, fontSize: 18 },
  err: { color: '#ff6b6b' },
  btn: { backgroundColor: colors.red, borderRadius: radius.button, paddingVertical: 16, alignItems: 'center' },
  btnText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  switch: { color: colors.gold, textAlign: 'center', marginTop: 8 },
})
