import { ClerkProvider } from '@clerk/clerk-expo'
import { tokenCache } from '@clerk/clerk-expo/token-cache'
import { StripeProvider } from '@stripe/stripe-react-native'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Text, View } from 'react-native'
import { useAutoUpdate } from '@/lib/updates'
import { TapToPayEducationHost } from '@/components/door/TapToPayEducationHost'
import { TapToPayFailureNotice } from '@/components/door/TapToPayFailureNotice'
import { TapToPayIntro } from '@/components/door/TapToPayIntro'
import { EventsProvider } from '@/lib/events'
import { TapToPayProvider } from '@/lib/tap-to-pay'
import { colors } from '@/lib/theme'

const clerkKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
const stripeKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ''

export default function RootLayout() {
  useAutoUpdate()
  if (!clerkKey) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <Text style={{ color: colors.text, textAlign: 'center' }}>
          This build is missing its sign-in key (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY). Rebuild after adding it in the Expo dashboard.
        </Text>
      </View>
    )
  }
  return (
    <ClerkProvider publishableKey={clerkKey} tokenCache={tokenCache}>
      <StripeProvider publishableKey={stripeKey} merchantIdentifier="merchant.com.lovenrnb.app" urlScheme="lovenrnb">
        <EventsProvider>
          <TapToPayProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, headerBackTitle: 'Back', headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="(tabs)" options={{ title: 'Home' }} />
            <Stack.Screen name="event/[slug]" options={{ headerShown: true, title: '', headerTransparent: true, headerTintColor: colors.text }} />
            <Stack.Screen name="brand/[key]" options={{ headerShown: true, title: '', headerTransparent: true, headerTintColor: colors.text }} />
            <Stack.Screen name="orders" options={{ headerShown: true, title: 'Order history', headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text }} />
            <Stack.Screen name="settings" options={{ headerShown: true, title: 'Settings', headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text }} />
            <Stack.Screen name="admin/index" options={{ headerShown: true, title: 'Admin portal', headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text }} />
            <Stack.Screen name="door/index" options={{ headerShown: true, title: 'Door mode', headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text }} />
            <Stack.Screen name="door/overview/[eventId]" options={{ headerShown: true, title: 'Event Overview', headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text }} />
            <Stack.Screen name="door/[eventId]" options={{ headerShown: true, title: 'Door mode', headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text }} />
            <Stack.Screen name="checkout/[slug]" options={{ presentation: 'modal', headerShown: false, }} />
            <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
          </Stack>
          <TapToPayEducationHost />
          <TapToPayIntro />
          <TapToPayFailureNotice />
          </TapToPayProvider>
        </EventsProvider>
      </StripeProvider>
    </ClerkProvider>
  )
}
