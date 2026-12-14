import { ClerkProvider } from '@clerk/clerk-expo'
import { tokenCache } from '@clerk/clerk-expo/token-cache'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { EventsProvider } from '@/lib/events'
import { colors } from '@/lib/theme'

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''

export default function RootLayout() {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <EventsProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="event/[slug]" options={{ headerShown: true, title: '', headerTransparent: true, headerTintColor: colors.text }} />
          <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
        </Stack>
      </EventsProvider>
    </ClerkProvider>
  )
}
