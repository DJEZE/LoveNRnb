import { feeUnitsPerPurchase } from '@/lib/tickets/bundle'

/**
 * num_items for Meta Purchase: the number of people admitted.
 * A 2-pack (Couples / BOGO) counts 2, a table counts its six guests, a single ticket counts 1.
 * The browser pixel and the server Conversions API both call this, so they always agree.
 */
export function purchaseAdmissions(
  lines: readonly { quantity: number; bundleSize?: number | null; admits?: number | null; isTable?: boolean | null }[],
): number {
  return lines.reduce((sum, line) => {
    const quantity = Number.isFinite(line.quantity) && line.quantity > 0 ? Math.floor(line.quantity) : 0
    return sum + quantity * feeUnitsPerPurchase(line)
  }, 0)
}
