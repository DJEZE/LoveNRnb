import crypto from 'node:crypto'
import { Prisma } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'
import { audit, SettingsError } from './store'

/** The only way promoter credit changes after booking. Needs a reason, is logged, and never touches a paid commission. */
export async function promoterCorrection(input: { bookingId: string; promoterId: string | null; reason: string; actor: string }): Promise<void> {
  if (!input.reason.trim()) throw new SettingsError('Say why the promoter is changing.')
  await getPrisma().$transaction(async (tx) => {
    const [b] = await tx.$queryRaw<{ id: string; kind: string; status: string; promoter_id: string | null; face_cents: number }[]>(Prisma.sql`SELECT id, kind, status, promoter_id, face_cents FROM experience_bookings WHERE id = ${input.bookingId} FOR UPDATE`)
    if (!b) throw new SettingsError('Booking not found.')
    const [c] = await tx.$queryRaw<{ id: string; status: string }[]>(Prisma.sql`SELECT id, status FROM promoter_commissions WHERE booking_id = ${b.id} FOR UPDATE`)
    if (c?.status === 'paid') throw new SettingsError('This commission was already paid. Reverse it first.')
    if (input.promoterId) {
      const [p] = await tx.$queryRaw<{ bps: number }[]>(Prisma.sql`SELECT section_commission_bps AS bps FROM promoters WHERE id = ${input.promoterId}`)
      if (!p) throw new SettingsError('Promoter not found.')
      if (b.kind === 'section' && b.face_cents > 0 && b.status !== 'refunded') {
        const amount = Math.round((b.face_cents * p.bps) / 10_000)
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO promoter_commissions (id, booking_id, promoter_id, amount_cents) VALUES (${crypto.randomUUID()}, ${b.id}, ${input.promoterId}, ${amount})
          ON CONFLICT (booking_id) DO UPDATE SET promoter_id = EXCLUDED.promoter_id, amount_cents = EXCLUDED.amount_cents, status = 'pending', updated_at = now()`)
      }
    } else if (c) await tx.$executeRaw(Prisma.sql`UPDATE promoter_commissions SET status = 'reversed', updated_at = now() WHERE id = ${c.id}`)
    await tx.$executeRaw(Prisma.sql`UPDATE experience_bookings SET promoter_id = ${input.promoterId}, updated_at = now() WHERE id = ${b.id}`)
    await audit(input.actor, 'promoter_corrected', b.id, { from: b.promoter_id, to: input.promoterId, reason: input.reason.trim().slice(0, 300) }, tx)
  })
}
