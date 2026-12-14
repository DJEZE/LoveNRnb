import * as SecureStore from 'expo-secure-store'
import type { OwnedTicket } from './api'

const INDEX = 'tickets.index'

export async function saveTickets(tickets: OwnedTicket[]): Promise<void> {
  try {
    await SecureStore.setItemAsync(INDEX, JSON.stringify(tickets.map((t) => t.id)))
    await Promise.all(tickets.map((t) => SecureStore.setItemAsync(`ticket.${t.id}`, JSON.stringify(t))))
  } catch {}
}

export async function loadTickets(): Promise<OwnedTicket[]> {
  try {
    const ids = JSON.parse((await SecureStore.getItemAsync(INDEX)) ?? '[]') as string[]
    const rows = await Promise.all(ids.map((id) => SecureStore.getItemAsync(`ticket.${id}`)))
    return rows.filter((r): r is string => !!r).map((r) => JSON.parse(r) as OwnedTicket)
  } catch {
    return []
  }
}

export async function clearTickets(): Promise<void> {
  try {
    const ids = JSON.parse((await SecureStore.getItemAsync(INDEX)) ?? '[]') as string[]
    await Promise.all(ids.map((id) => SecureStore.deleteItemAsync(`ticket.${id}`)))
    await SecureStore.deleteItemAsync(INDEX)
  } catch {}
}
