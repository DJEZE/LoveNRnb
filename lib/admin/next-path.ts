/** Login may only continue to an admin path. Anything else stays on the events list. */
export function safeAdminNext(value: string | null | undefined): string {
  if (!value) return '/admin/events'
  if (!value.startsWith('/admin/') && value !== '/admin') return '/admin/events'
  if (value.includes('\\') || value.includes('://') || value.includes('..')) return '/admin/events'
  if (!/^\/admin(?:\/[A-Za-z0-9._~/-]*)?$/.test(value)) return '/admin/events'
  return value
}
