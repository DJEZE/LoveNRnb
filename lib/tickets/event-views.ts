import crypto from 'node:crypto'
import { getPrisma } from './db'
import { consumeRateLimit } from './rate-limit'
import { EVENT_TIME_ZONE } from './zoned-time'

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|pingdom|monitor|curl|wget|python|axios|node-fetch|go-http/i
/** The same visitor reopening or refreshing the page inside this window is one visit. */
const SAME_VISIT_MS = 30 * 60 * 1000
const MAX_VISITS_PER_IP_HOUR = 60

export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT.test(userAgent)
}

/** YYYY-MM-DD in Central time. */
export function chicagoDay(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: EVENT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

/** A short, plain link name. Anything else is left out of the link counts. */
export function cleanRef(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const ref = value.trim().toLowerCase().replace(/\s+/g, '-')
  return /^[a-z0-9][a-z0-9._-]{0,59}$/.test(ref) ? ref : null
}

/** Counts one visit to a published event. Returns false for bots, repeats and unknown events. */
export async function recordEventView(input: {
  slug: string
  source: 'web' | 'app'
  ref?: unknown
  ip: string
  userAgent: string | null
  now?: Date
}): Promise<boolean> {
  if (isBot(input.userAgent)) return false
  const now = input.now ?? new Date()
  const prisma = getPrisma()
  const event = await prisma.event.findUnique({ where: { slug: input.slug }, select: { id: true, status: true } })
  if (event?.status !== 'published') return false

  // Only a hash of the visitor is kept, and the rate limit table clears itself after a day.
  const hash = (text: string) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 32)
  const visit = await consumeRateLimit({ route: 'event-view', subject: hash(`${event.id}|${input.ip}|${input.userAgent}`), limit: 1, windowMs: SAME_VISIT_MS, now })
  if (!visit.allowed) return false
  const perIp = await consumeRateLimit({ route: 'event-view-ip', subject: hash(`${event.id}|${input.ip}`), limit: MAX_VISITS_PER_IP_HOUR, windowMs: 60 * 60 * 1000, now })
  if (!perIp.allowed) return false

  const day = chicagoDay(now)
  const bySource = input.source === 'app' ? 'appViews' as const : 'webViews' as const
  await prisma.eventDailyView.upsert({
    where: { eventId_day: { eventId: event.id, day } },
    create: { eventId: event.id, day, views: 1, [bySource]: 1 },
    update: { views: { increment: 1 }, [bySource]: { increment: 1 } },
  })
  const ref = cleanRef(input.ref)
  if (ref) {
    await prisma.eventTrackingLinkView.upsert({
      where: { eventId_ref_day: { eventId: event.id, ref, day } },
      create: { eventId: event.id, ref, day, views: 1 },
      update: { views: { increment: 1 } },
    })
  }
  return true
}
