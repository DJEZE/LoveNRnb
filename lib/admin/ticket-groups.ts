import { getPrisma } from '@/lib/tickets/db'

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
