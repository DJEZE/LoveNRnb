import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { rateLimited } from '@/lib/security/limit'
import { getStripe, validateCartItems } from '@/lib/shop'
import { CHECKOUT_RATE_LIMIT, CHECKOUT_RATE_WINDOW_MS } from '@/lib/tickets/config'

// ---------------------------------------------------------------------------
// POST /api/checkout
// Creates a Stripe Checkout session and returns the redirect URL.
//
// Required env vars (set in Vercel dashboard):
//   STRIPE_SECRET_KEY          — Stripe dashboard → Developers → API Keys
//   NEXT_PUBLIC_SITE_URL       — your production URL, e.g. https://lovenrnb.com
//
// Body: { priceId: string } — a Stripe Price whose product is tagged shop=true.
// Ticket checkout does not use this route.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/checkout', CHECKOUT_RATE_LIMIT, CHECKOUT_RATE_WINDOW_MS)
  if (limited) return limited

  const { priceId } = await req.json()

  if (!priceId || typeof priceId !== 'string') {
    return NextResponse.json({ error: 'Missing priceId' }, { status: 400 })
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    console.error('Missing STRIPE_SECRET_KEY env var')
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }

  try {
    await validateCartItems([{ priceId, quantity: 1 }])
  } catch {
    return NextResponse.json({ error: 'Checkout failed' }, { status: 400 })
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lovenrnb.com'

  try {
    const stripe = getStripe()
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${siteUrl}/tickets?success=1`,
      cancel_url: `${siteUrl}/tickets?canceled=1`,
      billing_address_collection: 'required',
      phone_number_collection: { enabled: true },
      // This legacy route already limited methods. The cast keeps that request
      // compiling on the current SDK. Ticket checkout does not send this field.
      payment_method_types: ['card', 'afterpay_clearpay', 'klarna'],
    } as Stripe.Checkout.SessionCreateParams)

    return NextResponse.json({ url: session.url })
  } catch (err) {
    console.error('Stripe checkout error:', err)
    return NextResponse.json({ error: 'Checkout failed' }, { status: 500 })
  }
}
