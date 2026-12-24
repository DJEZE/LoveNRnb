// Laylo fan sync via the official GraphQL API:
// https://docs.laylo.com/en/articles/6520155-laylo-api
// POST https://laylo.com/api/graphql
// Authorization: Bearer ${LAYLO_API_TOKEN}
// Optionally set LAYLO_DROP_ID to attribute the signup to a Drop (productId).
// Send exactly one identifier: a valid phone is sent alone so SMS opt-in is not dropped.
// A missing token returns { ok: false, skipped: true } and never blocks fulfillment.

const LAYLO_GRAPHQL_URL = 'https://laylo.com/api/graphql'

// Only the identifier we mean to send is declared. Laylo uses the email and
// drops the phone when both are present, so a phone signup must not include email.
function subscribeQuery(variables: { email?: string; phoneNumber?: string; productId?: string }): string {
  const defs: string[] = []
  const args: string[] = []
  if (variables.email) {
    defs.push('$email: String')
    args.push('email: $email')
  }
  if (variables.phoneNumber) {
    defs.push('$phoneNumber: String')
    args.push('phoneNumber: $phoneNumber')
  }
  if (variables.productId) {
    defs.push('$productId: String')
    args.push('productId: $productId')
  }
  return `mutation(${defs.join(', ')}) { subscribeToUser(${args.join(', ')}) }`
}

export type LayloSyncResult = {
  ok: boolean
  skipped?: boolean
  status?: number
  error?: string
}

type LayloGraphqlBody = {
  data?: { subscribeToUser?: unknown } | null
  errors?: Array<{ message?: unknown }> | null
}

function toE164(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  if (digits.length > 7) return `+${digits}`
  return undefined
}

function graphqlErrorMessage(body: LayloGraphqlBody | null): string | undefined {
  if (!body?.errors?.length) return undefined
  const messages = body.errors
    .map((entry) => (typeof entry?.message === 'string' ? entry.message.trim() : ''))
    .filter((message) => message.length > 0)
  return messages.length > 0 ? messages.join('; ') : 'Laylo GraphQL error'
}

function redact(message: string, token: string): string {
  if (!token) return message
  return message.split(token).join('[redacted]')
}

export async function syncBuyerToLaylo(buyer: {
  email: string
  name: string | null
  phone: string | null
  // Kept so checkout and account callers stay compatible. subscribeToUser has no name fields.
  firstName?: string | null
  lastName?: string | null
}, dropOverride?: string): Promise<LayloSyncResult> {
  const token = process.env.LAYLO_API_TOKEN
  if (!token) return { ok: false, skipped: true }

  const phone = toE164(buyer.phone)
  const email = buyer.email?.trim() ?? ''
  const dropId = (dropOverride || process.env.LAYLO_DROP_ID)?.trim()

  const variables: { email?: string; phoneNumber?: string; productId?: string } = {}
  if (phone) variables.phoneNumber = phone
  else if (email) variables.email = email
  else return { ok: false, error: 'No email or phone to sync' }
  if (dropId) variables.productId = dropId

  try {
    const res = await fetch(LAYLO_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query: subscribeQuery(variables), variables }),
    })

    let body: LayloGraphqlBody | null = null
    try {
      body = await res.json() as LayloGraphqlBody
    } catch {
      body = null
    }

    const succeeded = res.ok && !body?.errors?.length && body?.data?.subscribeToUser === true
    if (succeeded) return { ok: true, status: res.status }

    const error = redact(
      graphqlErrorMessage(body) ?? (res.ok ? 'subscribeToUser did not return true' : `HTTP ${res.status}`),
      token,
    )
    console.error(JSON.stringify({
      level: 'warn',
      msg: 'laylo_sync_failed',
      status: res.status,
      error,
      email: email || undefined,
    }))
    return { ok: false, status: res.status, error }
  } catch (err) {
    const error = redact(err instanceof Error ? err.message : String(err), token)
    console.error(JSON.stringify({
      level: 'warn',
      msg: 'laylo_sync_error',
      error,
      email: email || undefined,
    }))
    return { ok: false, error }
  }
}
