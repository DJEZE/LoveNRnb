import { Link } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { colors, radius } from '@/lib/theme'

export function SignedOut({ message }: { message: string }) {
  return (
    <View style={s.wrap}>
      <Text style={s.msg}>{message}</Text>
      <Link href="/sign-in" asChild>
        <Pressable style={s.btn}><Text style={s.btnText}>Sign in or create account</Text></Pressable>
      </Link>
    </View>
  )
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 },
  msg: { color: colors.muted, fontSize: 16, textAlign: 'center' },
  btn: { backgroundColor: colors.red, paddingVertical: 14, paddingHorizontal: 24, borderRadius: radius.button },
  btnText: { color: colors.text, fontWeight: '700', fontSize: 16 },
})
