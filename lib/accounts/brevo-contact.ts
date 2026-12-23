export type BrevoContact = {
  email: string
  firstName: string
  lastName: string
  phone: string | null
  marketingOptIn: boolean
  /** City of the event they bought for (or the city page they signed up on). Added to the contact's CITY list. */
  city?: string | null
}

/** Cleans a city name for Brevo: letters, spaces, dots, apostrophes and hyphens; at most 40 characters. */
export function cleanCity(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const city = value.replace(/[^\p{L} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40)
  return city || null
}

/**
 * Brevo keeps one value per attribute, so CITY holds every city a contact has been tagged with,
 * comma separated ("Houston, Austin"). Segment with "CITY contains Houston".
 */
export function mergeCities(existing: unknown, city: string | null | undefined): string | null {
  const list = (typeof existing === 'string' ? existing : '').split(',').map((c) => c.trim()).filter(Boolean)
  const add = cleanCity(city)
  if (add && !list.some((c) => c.toLowerCase() === add.toLowerCase())) list.push(add)
  return list.length ? list.join(', ').slice(0, 250) : null
}

export function brevoContactBody(contact: BrevoContact, listId: string | undefined, cities?: string | null): Record<string, unknown> {
  const attributes: Record<string, string> = {
    FIRSTNAME: contact.firstName,
    LASTNAME: contact.lastName,
  }
  if (cities) attributes.CITY = cities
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
    const cities = contact.city ? mergeCities(await existingCities(contact.email, env.apiKey, fetchImpl), contact.city) : null
    const response = await fetchImpl('https://api.brevo.com/v3/contacts', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': env.apiKey,
      },
      body: JSON.stringify(brevoContactBody(contact, env.listId, cities)),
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

/** The contact's current CITY value, or null (new contact or any error — then only the new city is written). */
async function existingCities(email: string, apiKey: string, fetchImpl: typeof fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, {
      headers: { accept: 'application/json', 'api-key': apiKey },
    })
    if (!res.ok) return null
    const body = (await res.json().catch(() => null)) as { attributes?: Record<string, unknown> } | null
    return typeof body?.attributes?.CITY === 'string' ? body.attributes.CITY : null
  } catch {
    return null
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
