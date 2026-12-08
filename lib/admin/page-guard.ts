import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'

/** Server pages that read admin data. The middleware token is not enough after logout or deactivation. */
export async function requireAdminPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) redirect('/admin/login')
  return admin
}
