'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  TICKET_RETURN_POLL_MS,
  TICKET_RETURN_STATUS_PATH,
  ticketReturnWait,
} from '@/lib/tickets/return-path'
import { ReturnScreen } from './ReturnStates'

export function TicketReturnPoller({
  paymentIntentId,
  clientSecret,
  sessionId,
}: {
  paymentIntentId: string
  clientSecret: string
  sessionId: string
}) {
  const router = useRouter()
  const [phase, setPhase] = useState<'polling' | 'confirming'>('polling')

  useEffect(() => {
    let stopped = false
    const started = Date.now()
    let timer = 0

    async function tick() {
      if (stopped) return
      if (ticketReturnWait(Date.now() - started) === 'confirming') {
        setPhase('confirming')
        return
      }
      try {
        const params = new URLSearchParams()
        if (paymentIntentId) params.set('payment_intent', paymentIntentId)
        if (clientSecret) params.set('payment_intent_client_secret', clientSecret)
        if (sessionId) params.set('session_id', sessionId)
        const res = await fetch(`${TICKET_RETURN_STATUS_PATH}?${params.toString()}`, { cache: 'no-store' })
        const body = await res.json().catch(() => null) as { status?: string } | null
        if (stopped) return
        if (body?.status === 'ready' || body?.status === 'unauthorized') {
          router.refresh()
          return
        }
        if (body?.status === 'pending') {
          setPhase('confirming')
          return
        }
      } catch {
        // Keep polling until the deadline. A blip should not hide tickets that are about to land.
      }
      if (stopped) return
      timer = window.setTimeout(tick, TICKET_RETURN_POLL_MS)
    }

    void tick()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [clientSecret, paymentIntentId, router, sessionId])

  return <ReturnScreen phase={phase} />
}
