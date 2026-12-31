'use client'

import { useEffect } from 'react'
import { takePurchaseSlot, type PurchasePixel } from '@/lib/meta/events'
import { fbq, pixelId, setExternalId } from '@/lib/meta/pixel'

/**
 * /buy/success is a no-pixel page (its URL can carry payment secrets), and redirect payments (3DS, bank
 * checks) land here without ever firing the browser Purchase. Once the server has confirmed the payment
 * succeeded, this loads just the pixel, removes the query string so Meta never sees client secrets, and
 * sends the one Purchase. Renders nothing.
 */
export function BuySuccessPurchase({ purchase, paymentIntentId, externalId }: { purchase: PurchasePixel; paymentIntentId: string; externalId: string | null }) {
  useEffect(() => {
    const id = pixelId()
    if (!id) return
    let slot = true
    try {
      slot = takePurchaseSlot(paymentIntentId, window.sessionStorage)
    } catch {
      slot = true
    }
    if (!slot) return

    // Strip payment_intent_client_secret and the rest of the query BEFORE the pixel script loads.
    try {
      window.history.replaceState(window.history.state, '', window.location.pathname)
    } catch {
      return
    }

    if (!window.fbq) {
      // Standard Meta bootstrap, without the automatic PageView.
      const w = window as unknown as Record<string, unknown>
      const stub = function (...args: unknown[]) {
        const fn = stub as unknown as { callMethod?: (...a: unknown[]) => void; queue: unknown[] }
        if (fn.callMethod) fn.callMethod(...args)
        else fn.queue.push(args)
      } as unknown as Record<string, unknown>
      stub.push = stub
      stub.loaded = true
      stub.version = '2.0'
      stub.queue = []
      w.fbq = stub
      if (!w._fbq) w._fbq = stub
      const script = document.createElement('script')
      script.async = true
      script.src = 'https://connect.facebook.net/en_US/fbevents.js'
      document.head.appendChild(script)
      fbq('init', id)
    }
    setExternalId(externalId, 'account')
    fbq('track', 'Purchase', purchase.params, { eventID: purchase.eventId })
  }, [purchase, paymentIntentId, externalId])
  return null
}
