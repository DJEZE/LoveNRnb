import AsyncStorage from '@react-native-async-storage/async-storage'
import type { DoorTicket } from './api'

/** What the phone remembers so scanning keeps working with no signal. */
const cacheKey = (eventId: string) => `door:cache:${eventId}`
const queueKey = (eventId: string) => `door:queue:${eventId}`

export type QueuedScan = { ticketId: string; scannedAt: string }

export async function loadCache(eventId: string): Promise<DoorTicket[]> {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(eventId))
    return raw ? (JSON.parse(raw) as DoorTicket[]) : []
  } catch { return [] }
}
export async function saveCache(eventId: string, tickets: DoorTicket[]) {
  try { await AsyncStorage.setItem(cacheKey(eventId), JSON.stringify(tickets)) } catch {}
}
/** Marks tickets used on this phone when the scanner isn't open, so it can't approve them again with no signal. */
export async function markCachedCheckedIn(eventId: string, ticketIds: string[]) {
  const ids = new Set(ticketIds)
  const tickets = await loadCache(eventId)
  if (tickets.length) await saveCache(eventId, tickets.map((t) => (ids.has(t.id) ? { ...t, checkedIn: true } : t)))
}
export async function loadQueue(eventId: string): Promise<QueuedScan[]> {
  try {
    const raw = await AsyncStorage.getItem(queueKey(eventId))
    return raw ? (JSON.parse(raw) as QueuedScan[]) : []
  } catch { return [] }
}
export async function saveQueue(eventId: string, queue: QueuedScan[]) {
  try { await AsyncStorage.setItem(queueKey(eventId), JSON.stringify(queue)) } catch {}
}

/** Door progress from the ticket list on this phone. */
export function scanProgress(tickets: Pick<DoorTicket, 'checkedIn'>[]) {
  const totalCount = tickets.length
  const scannedCount = tickets.filter((t) => t.checkedIn).length
  return { scannedCount, totalCount, leftCount: totalCount - scannedCount, percent: totalCount ? (scannedCount / totalCount) * 100 : 0 }
}

/** Pure decision for an offline scan: unknown hash, already used, or valid. Kept separate so it can be tested. */
export function offlineDecision(
  hash: string,
  byHash: Map<string, DoorTicket>,
): { kind: 'invalid' } | { kind: 'used'; ticket: DoorTicket } | { kind: 'valid'; ticket: DoorTicket } | { kind: 'needs_online'; ticket: DoorTicket } {
  const ticket = byHash.get(hash)
  if (!ticket) return { kind: 'invalid' }
  if (ticket.checkedIn) return { kind: 'used', ticket }
  // A ticket with its own entry window is only checked by the server's clock, never approved offline.
  if (ticket.restricted) return { kind: 'needs_online', ticket }
  return { kind: 'valid', ticket }
}
