export type OrderOwner = {
  clerkUserId: string | null
  customerId: string | null
}

export type AccountViewer = {
  clerkUserId: string
  customerId: string | null
}

export function orderVisibleTo(order: OrderOwner, viewer: AccountViewer): boolean {
  if (order.clerkUserId && order.clerkUserId === viewer.clerkUserId) return true
  if (viewer.customerId && order.customerId === viewer.customerId) return true
  return false
}

export function orderAccessWhere(viewer: AccountViewer) {
  if (!viewer.customerId) return { clerkUserId: viewer.clerkUserId }
  return {
    OR: [
      { clerkUserId: viewer.clerkUserId },
      { customerId: viewer.customerId },
    ],
  }
}
