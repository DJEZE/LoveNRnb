import { hashEmail, hashIp, normalizeEmail } from './access-code'
import { getPrisma } from './db'

export async function recordTicketAudit(input: {
  action: string
  email?: string | null
  ip?: string | null
  outcome: string
}): Promise<void> {
  try {
    const email = input.email ? normalizeEmail(input.email) : null
    await getPrisma().ticketAccessAudit.create({
      data: {
        action: input.action,
        emailHash: email ? hashEmail(email) : null,
        ipHash: input.ip ? hashIp(input.ip) : null,
        outcome: input.outcome,
      },
    })
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'ticket_access_audit_failed',
      action: input.action,
      outcome: input.outcome,
      error: error instanceof Error ? error.message : 'audit failed',
    }))
  }
}
