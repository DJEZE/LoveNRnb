import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Location from 'expo-location'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, cityLabel, type AppEvent } from './api'

export const ALL_CITIES = 'All cities'
const KEY = 'lovenrnb.city'

type Ctx = {
  events: AppEvent[]
  loading: boolean
  error: boolean
  refresh: () => Promise<void>
  cities: string[]
  city: string
  setCity: (c: string) => void
  cityEvents: AppEvent[]
  detectCity: () => Promise<boolean>
}

const EventsContext = createContext<Ctx | null>(null)

export function EventsProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<AppEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [city, setCityState] = useState<string>(ALL_CITIES)

  const refresh = useCallback(async () => {
    try {
      setError(false)
      setEvents(await api.events())
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    AsyncStorage.getItem(KEY).then((v) => v && setCityState(v)).catch(() => {})
  }, [refresh])

  const cities = useMemo(() => {
    const set = new Set(events.map((e) => cityLabel(e.venue)))
    return [ALL_CITIES, ...Array.from(set).sort()]
  }, [events])

  const setCity = useCallback((c: string) => {
    setCityState(c)
    AsyncStorage.setItem(KEY, c).catch(() => {})
  }, [])

  const cityEvents = useMemo(
    () => (city === ALL_CITIES ? events : events.filter((e) => cityLabel(e.venue) === city)),
    [events, city],
  )

  const detectCity = useCallback(async () => {
    const perm = await Location.requestForegroundPermissionsAsync()
    if (perm.status !== 'granted') return false
    const pos = await Location.getLastKnownPositionAsync() ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low })
    if (!pos) return false
    const [place] = await Location.reverseGeocodeAsync(pos.coords)
    const match = cities.find((c) => place?.city && c.toLowerCase().startsWith(place.city.toLowerCase()))
    if (match) { setCity(match); return true }
    return false
  }, [cities, setCity])

  return (
    <EventsContext.Provider value={{ events, loading, error, refresh, cities, city, setCity, cityEvents, detectCity }}>
      {children}
    </EventsContext.Provider>
  )
}

export function useEvents(): Ctx {
  const ctx = useContext(EventsContext)
  if (!ctx) throw new Error('EventsProvider missing')
  return ctx
}
