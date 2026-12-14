import { Ionicons } from '@expo/vector-icons'
import { Tabs } from 'expo-router'
import { colors } from '@/lib/theme'

type IconName = keyof typeof Ionicons.glyphMap
const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color, size }: { color: unknown; size: number }) => <Ionicons name={icon} size={size} color={color as string} />,
})

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
      }}
    >
      <Tabs.Screen name="index" options={tab('Home', 'home')} />
      <Tabs.Screen name="explore" options={tab('Explore', 'search')} />
      <Tabs.Screen name="tickets" options={tab('My Tickets', 'ticket')} />
      <Tabs.Screen name="saved" options={tab('Saved', 'heart')} />
      <Tabs.Screen name="profile" options={tab('Profile', 'person')} />
    </Tabs>
  )
}
