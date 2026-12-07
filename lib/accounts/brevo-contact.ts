export type BrevoContact = {
  email: string
  firstName: string
  lastName: string
  phone: string | null
  marketingOptIn: boolean
}

export function brevoContactBody(contact: BrevoContact, listId: string | undefined): Record<string, unknown> {
  const attributes: Record<string, string> = {
    FIRSTNAME: contact.firstName,
    LASTNAME: contact.lastName,
  }
  const sms = toE164(contact.phone)
  if (sms) attributes.SMS = sms
  const body: Record<string, unknown> = {
    email: contact.email,
    updateEnabled: true,
    attributes,
    emailBlacklisted: !contact.marketingOptIn,
  }
  if (contact.marketingOptIn && listId && /^\d+$/.test(listId)) {
    body.listIds = [Number(listId)]
  }
  return body
}

export async function syncBrevoContact(
  contact: BrevoContact,
  env: { apiKey?: string; listId?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<'skipped' | 'updated' | 'failed'> {
  if (!env.apiKey) {
    console.error(JSON.stringify({ level: 'error', msg: 'brevo_contact_skipped', reason: 'missing_api_key' }))
    return 'skipped'
  }
  if (!contact.email || contact.email.endsWith('@accounts.invalid')) return 'skipped'
  try {
    const response = await fetchImpl('https://api.brevo.com/v3/contacts', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': env.apiKey,
      },
      body: JSON.stringify(brevoContactBody(contact, env.listId)),
    })
    if (response.ok || response.status === 204) return 'updated'
    const detail = await response.text().catch(() => '')
    console.error(JSON.stringify({
      level: 'error',
      msg: 'brevo_contact_failed',
      status: response.status,
      detail: detail.slice(0, 300),
    }))
    return 'failed'
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'brevo_contact_failed',
      error: error instanceof Error ? error.message : 'Brevo contact sync failed',
    }))
    return 'failed'
  }
}

function toE164(phone: string | null): string {
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  if (digits.length >= 8) return `+${digits}`
  return ''
}
