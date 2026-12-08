import { NextRequest } from 'next/server'
import { handleCustomerPhoto } from '@/lib/accounts/profile-photo-http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  return handleCustomerPhoto(req, { action: 'set' })
}

export async function DELETE(req: NextRequest) {
  return handleCustomerPhoto(req, { action: 'remove' })
}
