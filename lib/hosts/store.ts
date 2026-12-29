import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { NO_HOSTS, type EventHosts, type PublicHost } from './label'

/** Raw SQL for event_hosts / event_host_links (20261224000000_event_hosts). Fails soft until the SQL is run. */

export type Host = PublicHost & { brandSlug: string | null; description: string | null; supportEmail: string | null; active: boolean }

type HostRow = { id: string; slug: string; name: string; brand_slug: string | null; logo_url: string | null; description: string | null; website_url: string | null; support_email: string | null; active: boolean }
const toHost = (r: HostRow): Host => ({ id: r.id, slug: r.slug, name: r.name, brandSlug: r.brand_slug, logoUrl: r.logo_url, description: r.description, websiteUrl: r.website_url, supportEmail: r.support_email, active: r.active })
const toPublic = (h: Host): PublicHost => ({ id: h.id, slug: h.slug, name: h.name, logoUrl: h.logoUrl, websiteUrl: h.websiteUrl })

/** null = the host tables are not created yet. */
export async function hostTablesReady(): Promise<boolean> {
  try {
    await getPrisma().$queryRaw(Prisma.sql`SELECT 1 FROM event_host_links LIMIT 1`)
    return true
  } catch {
    return false
  }
}

export async function loadHosts(includeInactive = true): Promise<Host[]> {
  try {
    const rows = await getPrisma().$queryRaw<HostRow[]>(includeInactive
      ? Prisma.sql`SELECT * FROM event_hosts ORDER BY name`
      : Prisma.sql`SELECT * FROM event_hosts WHERE active ORDER BY name`)
    return rows.map(toHost)
  } catch {
    return []
  }
}

export async function loadHostBySlug(slug: string): Promise<Host | null> {
  try {
    const rows = await getPrisma().$queryRaw<HostRow[]>(Prisma.sql`SELECT * FROM event_hosts WHERE slug = ${slug} LIMIT 1`)
    return rows[0] ? toHost(rows[0]) : null
  } catch {
    return null
  }
}

export function slugify(name: string): string {
  return name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
}

export async function saveHost(input: { id?: string | null; name: string; slug?: string | null; brandSlug?: string | null; logoUrl?: string | null; description?: string | null; websiteUrl?: string | null; supportEmail?: string | null; active: boolean }): Promise<string> {
  const id = input.id || `host_${crypto.randomUUID()}`
  const slug = slugify(input.slug || input.name)
  if (!slug || !input.name.trim()) throw new Error('A host needs a name')
  await getPrisma().$executeRaw(Prisma.sql`
    INSERT INTO event_hosts (id, slug, name, brand_slug, logo_url, description, website_url, support_email, active)
    VALUES (${id}, ${slug}, ${input.name.trim()}, ${input.brandSlug ?? null}, ${input.logoUrl ?? null}, ${input.description ?? null}, ${input.websiteUrl ?? null}, ${input.supportEmail ?? null}, ${input.active})
    ON CONFLICT (id) DO UPDATE SET slug = EXCLUDED.slug, name = EXCLUDED.name, brand_slug = EXCLUDED.brand_slug, logo_url = EXCLUDED.logo_url,
      description = EXCLUDED.description, website_url = EXCLUDED.website_url, support_email = EXCLUDED.support_email, active = EXCLUDED.active, updated_at = now()`)
  return id
}

export async function loadEventHosts(eventIds: string[]): Promise<Map<string, EventHosts>> {
  const out = new Map<string, EventHosts>()
  if (eventIds.length === 0) return out
  try {
    const rows = await getPrisma().$queryRaw<(HostRow & { event_id: string; role: string; position: number })[]>(Prisma.sql`
      SELECT l.event_id, l.role, l.position, h.* FROM event_host_links l JOIN event_hosts h ON h.id = l.host_id
      WHERE l.event_id IN (${Prisma.join(eventIds)}) ORDER BY l.event_id, (l.role = 'primary') DESC, l.position, h.name`)
    for (const r of rows) {
      const cur = out.get(r.event_id) ?? { primary: null, cohosts: [] }
      const host = toPublic(toHost(r))
      if (r.role === 'primary') cur.primary = host
      else cur.cohosts.push(host)
      out.set(r.event_id, cur)
    }
  } catch {
    /* tables not created yet */
  }
  return out
}

export async function loadOneEventHosts(eventId: string): Promise<EventHosts> {
  return (await loadEventHosts([eventId])).get(eventId) ?? NO_HOSTS
}

/** Replaces an event's hosts in one transaction. The primary host can't also be a co-host. */
export async function setEventHosts(eventId: string, primaryId: string | null, cohostIds: string[]): Promise<void> {
  const co = [...new Set(cohostIds.filter((id) => id && id !== primaryId))]
  const prisma = getPrisma()
  await prisma.$transaction([
    prisma.$executeRaw(Prisma.sql`DELETE FROM event_host_links WHERE event_id = ${eventId}`),
    ...(primaryId ? [prisma.$executeRaw(Prisma.sql`INSERT INTO event_host_links (event_id, host_id, role, position) VALUES (${eventId}, ${primaryId}, 'primary', 0)`)] : []),
    ...co.map((id, i) => prisma.$executeRaw(Prisma.sql`INSERT INTO event_host_links (event_id, host_id, role, position) VALUES (${eventId}, ${id}, 'cohost', ${i + 1})`)),
  ])
}

/** Gives one event the same hosts as another, with the same roles and order. Never creates a host. */
export async function copyEventHostLinks(db: Prisma.TransactionClient, fromEventId: string, toEventId: string): Promise<void> {
  await db.$executeRaw(Prisma.sql`
    INSERT INTO event_host_links (event_id, host_id, role, position)
    SELECT ${toEventId}, host_id, role, position FROM event_host_links WHERE event_id = ${fromEventId}`)
}

/** Event ids whose PRIMARY host is this host. Used by host landing pages. */
export async function eventIdsForHost(hostId: string): Promise<string[]> {
  try {
    const rows = await getPrisma().$queryRaw<{ event_id: string }[]>(Prisma.sql`SELECT event_id FROM event_host_links WHERE host_id = ${hostId}`)
    return rows.map((r) => r.event_id)
  } catch {
    return []
  }
}

/** "Hosted by …" for one event, for emails and wallet passes. Null when no host is known. */
export async function hostedByForEvent(eventId: string, brand: string | null | undefined): Promise<string | null> {
  const { displayHosts, hostedByLabel } = await import('./label')
  return hostedByLabel(displayHosts(await loadOneEventHosts(eventId), brand))
}

/** Extra brand sites ticked for each event (event_destinations). Empty until that SQL is run. */
export async function loadEventDestinations(eventIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  if (eventIds.length === 0) return out
  try {
    const rows = await getPrisma().$queryRaw<{ event_id: string; site: string }[]>(Prisma.sql`
      SELECT event_id, site FROM event_destinations WHERE event_id IN (${Prisma.join(eventIds)})`)
    for (const r of rows) out.set(r.event_id, [...(out.get(r.event_id) ?? []), r.site])
  } catch {
    /* table not created yet */
  }
  return out
}

export async function setEventDestinations(eventId: string, sites: string[]): Promise<void> {
  const prisma = getPrisma()
  await prisma.$transaction([
    prisma.$executeRaw(Prisma.sql`DELETE FROM event_destinations WHERE event_id = ${eventId}`),
    ...sites.map((site) => prisma.$executeRaw(Prisma.sql`INSERT INTO event_destinations (event_id, site) VALUES (${eventId}, ${site}) ON CONFLICT DO NOTHING`)),
  ])
}
