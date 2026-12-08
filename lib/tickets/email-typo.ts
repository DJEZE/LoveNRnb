/** Popular inboxes and the domain typos buyers actually type. */

export const POPULAR_EMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'aol.com',
  'live.com',
  'me.com',
  'msn.com',
  'comcast.net',
  'att.net',
  'sbcglobal.net',
] as const

/** Endings that are never a real TLD. Checkout refuses these before payment. */
export const BLOCKED_EMAIL_TLDS = ['con', 'cmo', 'comm', 'vom', 'xom'] as const

const TLD_TYPOS: Record<string, string> = {
  con: 'com',
  cmo: 'com',
  comm: 'com',
  om: 'com',
  vom: 'com',
  xom: 'com',
  ner: 'net',
  nte: 'net',
}

/** .co is a real ending. Only these providers get a .com suggestion. */
const CO_AS_COM = new Set(['gmail', 'yahoo', 'hotmail', 'icloud', 'outlook'])

const BLOCKED = new Set<string>(BLOCKED_EMAIL_TLDS)

/** Inserts, deletes, substitutions, and adjacent swaps (a swap costs 2). */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length

  const rows = [new Array<number>(b.length + 1), new Array<number>(b.length + 1)]
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j

  for (let i = 1; i <= a.length; i += 1) {
    const current = rows[i % 2]
    const previous = rows[(i - 1) % 2]
    current[0] = i
    const leftChar = a.charCodeAt(i - 1)
    for (let j = 1; j <= b.length; j += 1) {
      const cost = leftChar === b.charCodeAt(j - 1) ? 0 : 1
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
    }
  }
  return rows[a.length % 2][b.length]
}

function distanceLimit(knownSldLength: number): number {
  // me, aol, msn, att, and live only match exactly, so mail.com is not rewritten to gmail.com.
  if (knownSldLength <= 4) return 0
  return 2
}

function tldMatches(typedTld: string, knownTld: string, knownSld: string): boolean {
  if (typedTld === knownTld) return true
  if (typedTld === 'co') return knownTld === 'com' && CO_AS_COM.has(knownSld)
  return TLD_TYPOS[typedTld] === knownTld
}

function suggestDomain(domain: string): string | null {
  const normalized = domain.trim().toLowerCase().replace(/\.$/, '')
  if ((POPULAR_EMAIL_DOMAINS as readonly string[]).includes(normalized)) return null
  const labels = normalized.split('.')
  if (labels.length !== 2) return null
  const [sld, tld] = labels
  if (!sld || !tld || !/^[a-z0-9-]+$/.test(sld) || !/^[a-z0-9-]+$/.test(tld)) return null

  let best: string | null = null
  let bestDist = Infinity
  let tied = false

  for (const known of POPULAR_EMAIL_DOMAINS) {
    const dot = known.indexOf('.')
    const knownSld = known.slice(0, dot)
    const knownTld = known.slice(dot + 1)
    const sldDist = editDistance(sld, knownSld)
    if (sldDist > distanceLimit(knownSld.length)) continue
    if (sldDist > 0 && sld[0] !== knownSld[0]) continue
    if (!tldMatches(tld, knownTld, knownSld)) continue
    const dist = sldDist + (tld === knownTld ? 0 : 1)
    if (dist === 0) continue
    if (dist < bestDist) {
      best = known
      bestDist = dist
      tied = false
    } else if (dist === bestDist && known !== best) {
      tied = true
    }
  }

  if (!best || tied) return null
  return best
}

/** Full address to offer, or null when the domain is already fine or not a known typo. */
export function suggestEmail(value: string): string | null {
  const trimmed = value.trim()
  const at = trimmed.indexOf('@')
  if (at <= 0 || at !== trimmed.lastIndexOf('@')) return null
  const local = trimmed.slice(0, at)
  if (!local || /\s/.test(local)) return null
  const domain = trimmed.slice(at + 1)
  if (!domain || /\s/.test(domain)) return null
  const corrected = suggestDomain(domain)
  if (!corrected) return null
  return `${local}@${corrected}`
}

export function emailTld(value: string): string | null {
  const trimmed = value.trim().toLowerCase()
  const at = trimmed.lastIndexOf('@')
  if (at < 0) return null
  const domain = trimmed.slice(at + 1).replace(/\.$/, '')
  const dot = domain.lastIndexOf('.')
  if (dot <= 0 || dot === domain.length - 1) return null
  const tld = domain.slice(dot + 1)
  if (!/^[a-z0-9-]+$/.test(tld)) return null
  return tld
}

export function blockedEmailTldMessage(value: string): string | null {
  const tld = emailTld(value)
  if (!tld || !BLOCKED.has(tld)) return null
  return `Check the email address. .${tld} isn't a real ending, so the tickets would never arrive.`
}
