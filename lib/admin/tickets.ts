export const TICKET_KINDS = [
  'ga',
  'ga_plus',
  'vip',
  'early_bird',
  'door',
  'comp',
  'staff',
  'group_bundle',
  'add_on',
] as const

export type TicketKindName = (typeof TICKET_KINDS)[number]

/** General admission. The schema's ordinary paid tier. */
export const DEFAULT_TICKET_KIND: TicketKindName = 'ga'

export const TICKET_KIND_LABELS: Record<TicketKindName, string> = {
  ga: 'General admission',
  ga_plus: 'GA+',
  vip: 'VIP',
  early_bird: 'Early bird',
  door: 'Door',
  comp: 'Comp',
  staff: 'Staff',
  group_bundle: 'Group bundle',
  add_on: 'Add-on',
}

export function isTicketKind(value: unknown): value is TicketKindName {
  return typeof value === 'string' && (TICKET_KINDS as readonly string[]).includes(value)
}

/** Blank and whitespace-only text is treated as omitted. */
export function optionalText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}
