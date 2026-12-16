import { after, NextRequest, NextResponse } from 'next/server'
import { stripeCustomerForSave } from '@/lib/accounts/checkout-customer'
import { syncBrevoContact } from '@/lib/accounts/brevo-contact'
import { readClerkProfile } from '@/lib/accounts/session'
import { ConfigError } from '@/lib/tickets/config'
import { createEmbeddedPayment } from '@/lib/tickets/embedded-payment'
import { clientIp } from '@/lib/tickets/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const rateSubject = clientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'))
    const idempotencyKey = req.headers.get('idempotency-key') ?? ''
    const body = await req.json().catch(() => null) as {
      items?: { ticketTypeId: string; quantity: number }[]
      firstName?: string
      lastName?: string
      email?: string
      phone?: string | null
      gender?: string | null
      promoCodeId?: string | null
      savePaymentMethod?: boolean
      fbp?: string | null
      fbc?: string | null
    } | null

    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: 'Choose at least one ticket.' }, { status: 400 })
    }

    const profile = await readClerkProfile()
    const savePaymentMethod = body.savePaymentMethod === true && Boolean(profile)
    const stripeCustomerId = profile && savePaymentMethod
      ? await stripeCustomerForSave(profile, {
        email: body.email ?? '',
        name: [body.firstName, body.lastName].filter(Boolean).join(' '),
      })
      : null
    const result = await createEmbeddedPayment({
      items: body.items,
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      phone: body.phone,
      gender: body.gender,
      promoCodeId: body.promoCodeId,
      idempotencyKey,
      rateSubject,
      clerkUserId: profile?.clerkUserId ?? null,
      stripeCustomerId,
      savePaymentMethod: Boolean(stripeCustomerId),
      attribution: {
        fbp: typeof body.fbp === 'string' ? body.fbp : null,
        fbc: typeof body.fbc === 'string' ? body.fbc : null,
        clientIp: rateSubject,
        clientUserAgent: req.headers.get('user-agent'),
      },
    })

    if (!result.ok) {
      const headers = result.retryAt
        ? { 'Retry-After': String(Math.max(1, Math.ceil((result.retryAt.getTime() - Date.now()) / 1000))) }
        : undefined
      return NextResponse.json(
        { error: result.error, remaining: result.remaining },
        { status: result.status, headers },
      )
    }
    // The email was valid enough to start a payment. Send it to Brevo now, not only after the order is paid,
    // so people who start checkout and leave are still on the list. Runs after the response, never blocks checkout.
    const buyerEmail = (body.email ?? '').trim().toLowerCase()
    if (buyerEmail) {
      after(() => syncBrevoContact({
        email: buyerEmail,
        firstName: (body.firstName ?? '').trim(),
        lastName: (body.lastName ?? '').trim(),
        phone: body.phone ?? null,
        marketingOptIn: true,
      }, { apiKey: process.env.BREVO_API_KEY, listId: process.env.BREVO_LIST_ID }).then(() => undefined))
    }
    return NextResponse.json({
      clientSecret: result.clientSecret,
      paymentIntentId: result.paymentIntentId,
      amountCents: result.amountCents,
      currency: result.currency,
    })
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_embedded_payment_failed',
      error: error instanceof Error ? error.message : 'Checkout failed',
    }))
    return NextResponse.json({ error: 'Checkout failed' }, { status: 500 })
  }
}
