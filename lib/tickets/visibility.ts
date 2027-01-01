const PRIVATE_KINDS = new Set(['comp', 'door', 'staff'])

/** Comp, door, and staff passes stay in admin. Every other kind can be sold on the public page. */
export function publicVisible(kind: string): boolean {
  return !PRIVATE_KINDS.has(kind)
}

export type ReleaseTier = {
  kind: string
  priceCents: number
  visibility: string
  isActive: boolean
  presaleOnly: boolean
  accessCode: string | null
  scheduledReleaseAt: Date | string | null
}

/** Why a ticket type cannot be released on a schedule, or null when it can. Only hidden, paid, ordinary tickets qualify. */
export function autoReleaseProblem(tier: ReleaseTier): string | null {
  if (tier.visibility !== 'hidden') return 'Only a hidden ticket can be set to show automatically.'
  if (!publicVisible(tier.kind)) return 'Comp, door, and staff tickets cannot be shown automatically.'
  if (tier.presaleOnly || tier.accessCode) return 'Presale and access code tickets cannot be shown automatically.'
  if (tier.priceCents <= 0) return 'Only a paid ticket can be set to show automatically.'
  if (!tier.scheduledReleaseAt) return 'Choose the date and time it should show.'
  return null
}

/**
 * The visibility guests get right now. A hidden ticket reads as public once its release time arrives, but only if
 * an admin opted it in (ticket_types.auto_release). The release time alone never shows anything, and neither does
 * another tier selling out.
 */
export function shownVisibility(tier: ReleaseTier, autoRelease: boolean, now: Date): string {
  if (!autoRelease || !tier.isActive || autoReleaseProblem(tier)) return tier.visibility
  return new Date(tier.scheduledReleaseAt!) <= now ? 'public' : tier.visibility
}
