'use client'

import { useEffect, useState } from 'react'
import { DoorScanner } from '@/components/scan/DoorScanner'

export default function AdminScanPage() {
  const [cutoff, setCutoff] = useState<string | null>(null)
  const [timeZone, setTimeZone] = useState('America/Chicago')

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('event')
    if (!id) return
    void fetch(`/api/admin/events/${id}`)
      .then(async (res) => res.ok ? res.json() : null)
      .then((event: { scanCutoffAt?: string | null; venue?: { timezone?: string } } | null) => {
        if (!event) return
        setCutoff(event.scanCutoffAt ?? null)
        if (event.venue?.timezone) setTimeZone(event.venue.timezone)
      })
      .catch(() => undefined)
  }, [])

  return (
    <DoorScanner
      title="Scan"
      backHref="/admin"
      allowOverride
      scanCutoffAt={cutoff}
      timeZone={timeZone}
    />
  )
}
