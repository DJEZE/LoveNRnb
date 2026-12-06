const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo'

function clientId() { return process.env.GOOGLE_CLIENT_ID ?? '' }
function clientSecret() { return process.env.GOOGLE_CLIENT_SECRET ?? '' }
function callbackUrl(origin: string) { return `${origin}/api/auth/customer/google/callback` }

export function googleEnabled(): boolean {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
}

export function googleAuthUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: callbackUrl(origin),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  })
  return `${GOOGLE_AUTH_URL}?${params.toString()}`
}

export type GoogleProfile = {
  id: string
  email: string
  name: string
  picture?: string
}

export async function exchangeGoogleCode(code: string, origin: string): Promise<GoogleProfile | null> {
  try {
    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId(),
        client_secret: clientSecret(),
        redirect_uri: callbackUrl(origin),
        grant_type: 'authorization_code',
      }),
    })
    if (!tokenRes.ok) return null
    const tokens = await tokenRes.json() as { access_token?: string }
    if (!tokens.access_token) return null

    const userRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })
    if (!userRes.ok) return null
    const user = await userRes.json() as { id?: string; email?: string; name?: string; picture?: string }
    if (!user.id || !user.email) return null
    return { id: user.id, email: user.email, name: user.name ?? user.email, picture: user.picture }
  } catch {
    return null
  }
}
