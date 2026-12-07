import { getPrisma } from './db'
import { PROMO_INVALID_ERROR, promoIsRedeemable } from './promo'

export async function loadRedeemablePromo(promoCodeId: string | null | undefined, eventId: string, now = new Date()) {
  const id = promoCodeId?.trim() ?? ''
  if (!id) return { ok: true as const, promo: null }
  const promo = await getPrisma().promoCode.findUnique({ where: { id } })
  if (!promo || !promoIsRedeemable(promo, now, eventId)) {
    return { ok: false as const, status: 409 as const, error: PROMO_INVALID_ERROR }
  }
  return { ok: true as const, promo }
}
