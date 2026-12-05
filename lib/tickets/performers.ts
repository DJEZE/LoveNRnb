import { stripPoshUrls, usableExternalUrl } from './posh'

const NAME_MAX = 80
const ROLE_MAX = 40

export type PerformerInput = {
  name: string
  role: string
  photoUrl: string | null
  linkUrl: string | null
}

export type PublicPerformer = PerformerInput & { id: string }

export function parsePerformerLink(value: unknown): { ok: true; linkUrl: string | null } | { ok: false; error: string } {
  if (value == null) return { ok: true, linkUrl: null }
  if (typeof value !== 'string') return { ok: false, error: 'Link must be an http or https URL.' }
  const trimmed = value.trim()
  if (!trimmed) return { ok: true, linkUrl: null }
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, error: 'Link must be an http or https URL.' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Link must be an http or https URL.' }
  }
  return { ok: true, linkUrl: url.toString() }
}

export function parsePerformerInput(body: {
  name?: unknown
  role?: unknown
  photoUrl?: unknown
  linkUrl?: unknown
}): { ok: true; performer: PerformerInput } | { ok: false; error: string } {
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const role = typeof body.role === 'string' ? body.role.trim() : ''
  if (!name || name.length > NAME_MAX) return { ok: false, error: 'Enter a performer name.' }
  if (!role || role.length > ROLE_MAX) return { ok: false, error: 'Enter a role, such as DJ or Host.' }
  const photo = parsePerformerLink(body.photoUrl)
  if (!photo.ok) return { ok: false, error: 'Photo must be an http or https URL.' }
  const link = parsePerformerLink(body.linkUrl)
  if (!link.ok) return link
  return { ok: true, performer: { name, role, photoUrl: photo.linkUrl, linkUrl: link.linkUrl } }
}

export function orderedPerformerIds(currentIds: string[], nextIds: string[]): { id: string; sortOrder: number }[] | null {
  if (nextIds.length !== currentIds.length) return null
  const current = new Set(currentIds)
  if (new Set(nextIds).size !== nextIds.length) return null
  if (!nextIds.every((id) => current.has(id))) return null
  return nextIds.map((id, sortOrder) => ({ id, sortOrder }))
}

function shownText(value: string, fallback: string): string {
  const stripped = stripPoshUrls(value)
  if (stripped === value) return value
  return stripped.trim() || fallback
}

export function publicLineup(rows: {
  id: string
  name: string
  role: string
  photoUrl: string | null
  linkUrl: string | null
  sortOrder: number
}[]): PublicPerformer[] {
  return rows
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((row) => ({
      id: row.id,
      name: shownText(row.name, 'Performer'),
      role: shownText(row.role, 'Artist'),
      photoUrl: usableExternalUrl(row.photoUrl),
      linkUrl: usableExternalUrl(row.linkUrl),
    }))
}
