import type { CSSProperties } from 'react'
import { getPublicEventBySlug } from '@/lib/tickets/catalog'
import { formatCents } from '@/lib/tickets/money'
import { publicFromCents } from '@/lib/tickets/offer'

const VALENTINE_SLUG = 'lovenrnb-the-valentine-s-experience'

/**
 * Purchase link whose label includes the lowest per-person all-in price.
 * Same number as the event page "Buy tickets from" button. If the catalog
 * cannot be read, the link stays the plain label.
 */
export async function AllInTicketLink({
  href,
  className,
  style,
  label = 'Get Tickets',
  slug = VALENTINE_SLUG,
}: {
  href: string
  className?: string
  style?: CSSProperties
  label?: string
  slug?: string
}) {
  let text = label
  try {
    const event = await getPublicEventBySlug(slug)
    const cents = event ? publicFromCents(event.tiers) : null
    if (cents != null) {
      const currency = event?.tiers.find((tier) => tier.visibility === 'public' && tier.onSale && tier.selectable > 0)?.currency ?? 'usd'
      text = `${label} from ${formatCents(cents, currency)}`
    }
  } catch {
    text = label
  }
  return (
    <a href={href} className={className} style={style}>
      {text}
    </a>
  )
}
