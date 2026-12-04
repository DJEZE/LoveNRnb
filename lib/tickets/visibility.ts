const PRIVATE_KINDS = new Set(['comp', 'door', 'staff'])

/** Comp, door, and staff passes stay in admin. Every other kind can be sold on the public page. */
export function publicVisible(kind: string): boolean {
  return !PRIVATE_KINDS.has(kind)
}
