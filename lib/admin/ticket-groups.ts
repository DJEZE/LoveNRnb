import type { TicketGroup } from '@prisma/client'
import { getPrisma } from '@/lib/tickets/db'

export const TICKET_GROUP_NAME_MAX = 60

/** Full replacement order for one event. Rejects a list that adds, drops, or repeats a group. */
export function orderedTicketGroupIds(
  currentIds: string[],
  nextIds: string[],
): { id: string; sortOrder: number }[] | null {
  if (nextIds.length !== currentIds.length) return null
  const current = new Set(currentIds)
  if (new Set(nextIds).size !== nextIds.length) return null
  if (!nextIds.every((id) => current.has(id))) return null
  return nextIds.map((id, sortOrder) => ({ id, sortOrder }))
}

/**
 * Updates the group name only. Ticket types, orders, and issued tickets are left alone.
 * The group must belong to the given event.
 */
export async function renameTicketGroup(
  id: string,
  eventId: string,
  rawName: unknown,
): Promise<{ ok: true; group: TicketGroup } | { ok: false; status: number; error: string }> {
  if (typeof rawName !== 'string') return { ok: false, status: 400, error: 'Name is required' }
  const name = rawName.trim()
  if (!name) return { ok: false, status: 400, error: 'Name is required' }
  if (name.length > TICKET_GROUP_NAME_MAX) {
    return { ok: false, status: 400, error: 'Name must be 60 characters or fewer' }
  }
  if (!eventId) return { ok: false, status: 400, error: 'eventId is required' }

  const prisma = getPrisma()
  const updated = await prisma.ticketGroup.updateMany({
    where: { id, eventId },
    data: { name },
  })
  if (updated.count !== 1) return { ok: false, status: 404, error: 'Group not found' }
  const group = await prisma.ticketGroup.findUniqueOrThrow({ where: { id } })
  return { ok: true, group }
}

export async function removeTicketGroup(
  id: string,
  moveTickets: boolean,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const prisma = getPrisma()
  const group = await prisma.ticketGroup.findUnique({
    where: { id },
    include: { _count: { select: { ticketTypes: true } } },
  })
  if (!group) return { ok: false, status: 404, error: 'Group not found' }
  if (group._count.ticketTypes > 0 && !moveTickets) {
    return { ok: false, status: 409, error: 'This group still has tickets. Move them out, or confirm that they should become ungrouped.' }
  }
  if (group._count.ticketTypes > 0) {
    await prisma.ticketType.updateMany({ where: { groupId: id }, data: { groupId: null } })
  }
  await prisma.ticketGroup.delete({ where: { id } })
  return { ok: true }
}
