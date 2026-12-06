import { NextRequest, NextResponse } from 'next/server'
import { auth, currentUser, clerkClient } from '@clerk/nextjs/server'
import { parseBuyerGender } from '@/lib/tickets/buyer'

export const runtime = 'nodejs'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ customer: null })

  const user = await currentUser()
  if (!user) return NextResponse.json({ customer: null })

  const email = user.emailAddresses[0]?.emailAddress ?? ''
  const firstName = user.firstName ?? ''
  const lastName = user.lastName ?? ''
  const name = [firstName, lastName].filter(Boolean).join(' ')
  const phone = (user.phoneNumbers[0]?.phoneNumber ?? '') as string
  const gender = parseBuyerGender((user.privateMetadata as Record<string, unknown>)?.gender as string | undefined)

  return NextResponse.json({
    customer: {
      name,
      email,
      phone,
      gender: gender && gender !== 'invalid' ? gender : null,
    },
  })
}

export async function PATCH(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const body = await req.json().catch(() => ({})) as { gender?: string }
  const gender = parseBuyerGender(body.gender)
  if (!gender || gender === 'invalid') {
    return NextResponse.json({ error: 'Invalid gender' }, { status: 400 })
  }

  const client = await clerkClient()
  await client.users.updateUserMetadata(userId, {
    privateMetadata: { gender },
  })

  return NextResponse.json({ ok: true })
}
