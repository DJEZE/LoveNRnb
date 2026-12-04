'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { DoorScanner } from '@/components/scan/DoorScanner'

export function AdminScan() {
  const eventId = useSearchParams().get('event')
  const [cutoff, setCutoff] = useState<string | null>(null)
  const [timeZone, setTimeZone] = useState('America/Chicago')

  useEffect(() => {
    if (!eventId) return
    void fetch(`/api/admin/events/${eventId}`)
      .then(async (res) => res.ok ? res.json() : null)
      .then((event: { scanCutoffAt?: string | null; venue?: { timezone?: string } } | null) => {
        if (!event) return
        setCutoff(event.scanCutoffAt ?? null)
        if (event.venue?.timezone) setTimeZone(event.venue.timezone)
      })
      .catch(() => undefined)
  }, [eventId])

  return (
    <DoorScanner
      title="Scan"
      backHref="/admin"
      ordersHref={eventId ? `/admin/events/${eventId}/orders` : '/admin/scan/orders'}
      allowOverride
      scanCutoffAt={cutoff}
      timeZone={timeZone}
    />
  )
}
