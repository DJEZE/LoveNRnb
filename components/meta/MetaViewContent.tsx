'use client'

import { useEffect } from 'react'
import { centsToDollars } from '@/lib/meta/events'
import { trackViewContent } from '@/lib/meta/pixel'

/**
 * valueCents is the lowest on-sale public per-person all-in price.
 * Omitted when the event has nothing on sale. Currency is always USD.
 */
export function MetaViewContent({
  eventId,
  eventName,
  valueCents,
}: {
  eventId: string
  eventName: string
  valueCents: number | null
}) {
  useEffect(() => {
    trackViewContent({
      content_name: eventName,
      content_ids: [eventId],
      contents: [{ id: eventId, quantity: 1 }],
      content_type: 'product',
      currency: 'USD',
      ...(valueCents != null ? { value: centsToDollars(valueCents) } : {}),
    })
  }, [eventId, eventName, valueCents])

  return null
}
