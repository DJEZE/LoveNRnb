'use client'

import { useEffect } from 'react'
import { trackViewContent } from '@/lib/meta/pixel'

export function MetaViewContent({
  eventId,
  eventName,
}: {
  eventId: string
  eventName: string
}) {
  useEffect(() => {
    trackViewContent({
      content_name: eventName,
      content_ids: [eventId],
      content_type: 'product',
    })
  }, [eventId, eventName])

  return null
}
