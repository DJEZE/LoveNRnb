import { NextRequest, NextResponse } from 'next/server'
import { getPrisma } from '@/lib/tickets/db'
import { createResetToken } from '@/lib/customer/auth'
import { sendPasswordResetEmail } from '@/lib/customer/email'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { email?: string } | null
  const email = (body?.email ?? '').trim().toLowerCase()
  if (!email) return NextResponse.json({ ok: true }) // don't reveal existence

  const customer = await getPrisma().customer.findUnique({ where: { email } })
  if (customer) {
    const token = await createResetToken(customer.id)
    const origin = req.headers.get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lovenrnb.com'
    const resetUrl = `${origin}/account/reset-password?token=${token}`
    void sendPasswordResetEmail(customer.email, customer.name, resetUrl)
  }
  // Always return success to not reveal account existence
  return NextResponse.json({ ok: true })
}
