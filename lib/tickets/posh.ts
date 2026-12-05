const POSH_HOST = ['posh', 'vip'].join('.')

/** True when the URL host is the old ticket site or a subdomain of it. */
export function isPoshVipUrl(value: string | null | undefined): boolean {
  if (!value) return false
  const trimmed = value.trim()
  if (!trimmed) return false
  const candidate = trimmed.startsWith('//')
    ? `https:${trimmed}`
    : /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`
  try {
    const url = new URL(candidate)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    return host === POSH_HOST || host.endsWith(`.${POSH_HOST}`)
  } catch {
    return false
  }
}

/** Drop a stored URL that would send a visitor to the old ticket site. Other values pass through. */
export function usableExternalUrl(value: string | null | undefined): string | null {
  if (value == null) return null
  const trimmed = value.trim()
  if (!trimmed || isPoshVipUrl(trimmed)) return null
  return trimmed
}

/**
 * Remove old-ticket-site URLs from public copy.
 * Text with no such URL is returned unchanged, including its whitespace.
 */
export function stripPoshUrls(value: string): string {
  let changed = false
  const next = value.replace(/\S+/g, (token) => {
    const core = token.replace(/^[([{'"]+|[)\]}'",.]+$/g, '')
    if (core && isPoshVipUrl(core)) {
      changed = true
      return ''
    }
    return token
  })
  if (!changed) return value
  return next.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n')
}
