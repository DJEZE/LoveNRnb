import crypto from 'node:crypto'
import { after } from 'next/server'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { isFiftyFridaysSlug } from './config'

const newId = () => crypto.randomUUID()

/**
 * Called after any ticket order is issued. Returns true for a FIFTY FRIDAYS order, which tells the shared
 * fulfillment to skip its automatic marketing sign-up: here contacts are only synced with consent, by the queue.
 * Never throws: the ticket is already valid, and reconcileSession repairs a missed booking.
 */
export async function onOrderIssued(orderId: string, holdIds: string[]): Promise<boolean> {
  try {
    const order = await getPrisma().order.findUnique({ where: { id: orderId }, select: { event: { select: { slug: true } } } })
    if (!order || !isFiftyFridaysSlug(order.event.slug)) return false
    const hold = holdIds.length ? await getPrisma().inventoryHold.findFirst({ where: { id: { in: holdIds } }, select: { idempotencyKey: true } }) : null
    await confirmOrder(orderId, hold?.idempotencyKey.replace(/_\d+$/, '') ?? null)
    try {
      // Sync this guest right after the response. Outside a request (tests, scripts) the daily run picks it up.
      after(async () => { await (await import('./sync')).runSyncJobs(6) })
    } catch { /* no request to run after */ }
    return true
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'fifty_fridays_confirm_failed', orderId, error: error instanceof Error ? error.message.slice(0, 200) : 'unknown' }))
    return true
  }
}

/** Turns a paid (or free) order into a confirmed booking exactly once, with its commission and sync jobs. */
export async function confirmOrder(orderId: string, bookingKey: string | null): Promise<void> {
  const prisma = getPrisma()
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: { include: { ticketType: true } }, tickets: { select: { status: true } } } })
  if (!order || !['paid', 'partially_refunded', 'disputed'].includes(order.status)) return
  const [session] = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT id FROM experience_sessions WHERE event_id = ${order.eventId}`)
  if (!session) return
  await reconcileStatuses(session.id)
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`ffconfirm:${orderId}`}))`)
    const done = await tx.$queryRaw<unknown[]>(Prisma.sql`SELECT 1 FROM experience_bookings WHERE order_id = ${orderId}`)
    if (done.length) return
    const face = Math.max(0, order.faceCents - order.discountCents)
    let row = bookingKey ? (await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT id FROM experience_bookings WHERE booking_key = ${bookingKey} AND session_id = ${session.id} AND order_id IS NULL FOR UPDATE`))[0] : undefined
    if (row) {
      await tx.$executeRaw(Prisma.sql`UPDATE experience_bookings SET order_id = ${orderId}, status = 'confirmed', face_cents = ${face}, updated_at = now() WHERE id = ${row.id}`)
    } else {
      // Bought through the LoveNRnB app's own checkout: no consent or promoter was collected, so none is assumed.
      const type = order.items[0]?.ticketType
      const [sec] = type ? await tx.$queryRaw<{ code: string }[]>(Prisma.sql`SELECT code FROM session_sections WHERE ticket_type_id = ${type.id}`) : []
      const [adm] = type ? await tx.$queryRaw<{ key: string }[]>(Prisma.sql`SELECT key FROM session_admissions WHERE ticket_type_id = ${type.id}`) : []
      const quantity = order.items.reduce((n, i) => n + i.quantity, 0)
      row = { id: newId() }
      await tx.$executeRaw(Prisma.sql`
        INSERT INTO experience_bookings (id, booking_key, session_id, kind, status, section_code, order_id, name, email, phone, party_size, quantity, face_cents, created_at)
        VALUES (${row.id}, ${`order:${orderId}`}, ${session.id}, ${sec ? 'section' : adm?.key === 'ladies' ? 'ladies_rsvp' : adm?.key === 'guestlist' ? 'guestlist' : adm?.key === 'comp' ? 'comp' : 'admission'}, 'confirmed', ${sec?.code ?? null}, ${orderId},
          ${order.name}, ${order.email}, ${order.phone}, ${quantity}, ${quantity}, ${face}, ${order.createdAt})`)
    }
    // Commission: only paid sections, only with a promoter, on the reservation fee itself (never the buyer fee).
    await tx.$executeRaw(Prisma.sql`
      INSERT INTO promoter_commissions (id, booking_id, promoter_id, amount_cents)
      SELECT ${newId()}, b.id, b.promoter_id, ROUND(b.face_cents * p.section_commission_bps / 10000.0)
      FROM experience_bookings b JOIN promoters p ON p.id = b.promoter_id WHERE b.id = ${row.id} AND b.kind = 'section' AND b.face_cents > 0
      ON CONFLICT (booking_id) DO NOTHING`)
    // Someone whose free RSVP lapsed and then paid is one guest, not two.
    await tx.$executeRaw(Prisma.sql`
      UPDATE experience_bookings o SET status = 'converted', updated_at = now() FROM experience_bookings n
      WHERE n.id = ${row.id} AND n.kind = 'admission' AND o.session_id = n.session_id AND o.email = n.email AND o.kind = 'ladies_rsvp' AND o.status = 'confirmed' AND o.order_id IS NOT NULL`)
    for (const provider of ['brevo', 'laylo']) {
      await tx.$executeRaw(Prisma.sql`INSERT INTO marketing_sync_jobs (id, dedupe_key, provider, booking_id) VALUES (${newId()}, ${`${provider}:booked:${row.id}`}, ${provider}, ${row.id}) ON CONFLICT (dedupe_key) DO NOTHING`)
    }
  }, { timeout: 20_000, maxWait: 10_000 })
}

/** Copies refunds, voids and check-ins from the ticket tables (the source of truth) onto bookings and commissions. */
async function reconcileStatuses(sessionId: string): Promise<void> {
  const db = getPrisma()
  await db.$executeRaw(Prisma.sql`
    UPDATE experience_bookings b SET status = x.next, updated_at = now() FROM (
      SELECT b2.id, CASE
        WHEN o.status IN ('refunded','cancelled') THEN 'refunded'
        WHEN EXISTS (SELECT 1 FROM tickets t WHERE t.order_id = o.id AND t.status = 'checked_in') THEN 'checked_in'
        WHEN NOT EXISTS (SELECT 1 FROM tickets t WHERE t.order_id = o.id AND t.status IN ('issued','transferred')) THEN 'canceled'
        ELSE b2.status END AS next
      FROM experience_bookings b2 JOIN orders o ON o.id = b2.order_id WHERE b2.session_id = ${sessionId} AND b2.status IN ('confirmed','checked_in','converted','canceled')) x
    WHERE b.id = x.id AND b.status <> x.next AND NOT (b.status = 'converted' AND x.next = 'confirmed')`)
  await db.$executeRaw(Prisma.sql`
    UPDATE promoter_commissions c SET status = 'reversed', updated_at = now() FROM experience_bookings b JOIN orders o ON o.id = b.order_id
    WHERE c.booking_id = b.id AND b.session_id = ${sessionId} AND c.status <> 'reversed' AND (b.status = 'refunded' OR o.status = 'disputed')`)
  // A partial refund shrinks the reservation fee, so the commission shrinks with it (until it has been paid out).
  await db.$executeRaw(Prisma.sql`
    UPDATE promoter_commissions c SET amount_cents = x.due, updated_at = now() FROM (
      SELECT c2.id, ROUND(GREATEST(0, b.face_cents - (SELECT COALESCE(SUM(r.amount_cents), 0) FROM refunds r WHERE r.order_id = o.id)) * p.section_commission_bps / 10000.0)::int AS due
      FROM promoter_commissions c2 JOIN experience_bookings b ON b.id = c2.booking_id JOIN orders o ON o.id = b.order_id JOIN promoters p ON p.id = c2.promoter_id
      WHERE b.session_id = ${sessionId} AND o.status = 'partially_refunded' AND c2.status IN ('pending','earned')) x
    WHERE c.id = x.id AND c.amount_cents > x.due`)
}

/**
 * Brings one Friday up to date: refunds, check-ins, abandoned checkouts, orders whose booking was missed, and
 * commissions that became earned once the night was over.
 */
export async function reconcileSession(sessionId: string, now = new Date()): Promise<void> {
  const db = getPrisma()
  const stale = new Date(now.getTime() - 20 * 60_000)
  await db.$executeRaw(Prisma.sql`
    UPDATE inventory_holds h SET status = 'expired' FROM experience_bookings b
    WHERE b.session_id = ${sessionId} AND b.status = 'pending_payment' AND b.order_id IS NULL AND h.idempotency_key = b.booking_key || '_0' AND h.status = 'active'
      AND (h.stripe_payment_intent_id IS NOT NULL AND h.grace_until <= ${now} OR h.stripe_payment_intent_id IS NULL AND h.created_at < ${stale})`)
  await db.$executeRaw(Prisma.sql`
    UPDATE experience_bookings b SET status = 'expired', updated_at = now()
    WHERE b.session_id = ${sessionId} AND b.status = 'pending_payment' AND b.order_id IS NULL AND b.created_at < ${stale}
      AND NOT EXISTS (SELECT 1 FROM inventory_holds h WHERE h.idempotency_key = b.booking_key || '_0' AND h.status = 'active')`)
  const missed = await db.$queryRaw<{ id: string; key: string | null }[]>(Prisma.sql`
    SELECT o.id, COALESCE((SELECT h.idempotency_key FROM inventory_holds h WHERE h.stripe_payment_intent_id = o.stripe_payment_intent_id LIMIT 1),
      -- Free orders have no Stripe id on the hold: match the used hold of the same guest and ticket instead.
      (SELECT h.idempotency_key FROM inventory_holds h JOIN order_items i ON i.order_id = o.id AND i.ticket_type_id = h.ticket_type_id
        JOIN experience_bookings p ON p.booking_key || '_0' = h.idempotency_key AND p.order_id IS NULL WHERE h.status = 'converted' AND h.buyer_email = o.email LIMIT 1)) AS key
    FROM experience_sessions s JOIN orders o ON o.event_id = s.event_id
    WHERE s.id = ${sessionId} AND o.status IN ('paid','partially_refunded','disputed') AND NOT EXISTS (SELECT 1 FROM experience_bookings b WHERE b.order_id = o.id)`)
  for (const m of missed) await confirmOrder(m.id, m.key?.replace(/_\d+$/, '') ?? null)
  await reconcileStatuses(sessionId)
  await db.$executeRaw(Prisma.sql`
    UPDATE promoter_commissions c SET status = 'earned', updated_at = now()
    FROM experience_bookings b JOIN experience_sessions s ON s.id = b.session_id JOIN events e ON e.id = s.event_id
    WHERE c.booking_id = b.id AND b.session_id = ${sessionId} AND c.status = 'pending' AND s.status <> 'canceled' AND COALESCE(e.ends_at, e.starts_at) < ${now}`)
}
