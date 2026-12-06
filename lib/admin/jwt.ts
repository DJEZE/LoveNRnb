import { SignJWT, jwtVerify } from 'jose'

export const ADMIN_JWT_COOKIE = 'admin_jwt'

function getJwtSecret(): Uint8Array {
  const secret = process.env.ADMIN_JWT_SECRET ?? process.env.CLERK_SECRET_KEY ?? ''
  if (!secret) throw new Error('ADMIN_JWT_SECRET env var is not set')
  return new TextEncoder().encode(secret)
}

export async function signAdminJWT(adminUserId: string, role: string): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(adminUserId)
    .setExpirationTime('30d')
    .sign(getJwtSecret())
}

export async function verifyAdminJWT(token: string): Promise<{ adminUserId: string; role: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret())
    if (typeof payload.sub !== 'string') return null
    return { adminUserId: payload.sub, role: String(payload.role ?? 'admin') }
  } catch {
    return null
  }
}
