'use client'

import { useEffect } from 'react'
import { centsToDollars } from '@/lib/meta/events'
import { trackViewContent } from '@/lib/meta/pixel'
import { browserSourceDomain, type MetaBrandParams } from '@/lib/meta/brand-params'

/**
 * valueCents is the lowest on-sale public per-person all-in price.
 * Omitted when the event has nothing on sale. Currency is always USD.
 */
export function MetaViewContent({
  eventId,
  eventName,
  valueCents,
  metaBrand,
}: {
  eventId: string
  eventName: string
  valueCents: number | null
  metaBrand?: MetaBrandParams
}) {
  const brandKey = JSON.stringify(metaBrand ?? {})
  useEffect(() => {
    trackViewContent({
      content_name: eventName,
      content_ids: [eventId],
      contents: [{ id: eventId, quantity: 1 }],
      content_type: 'product',
      currency: 'USD',
      ...(valueCents != null ? { value: centsToDollars(valueCents) } : {}),
      ...(JSON.parse(brandKey) as MetaBrandParams),
      source_domain: browserSourceDomain(),
    })
  }, [eventId, eventName, valueCents, brandKey])

  return null
}
