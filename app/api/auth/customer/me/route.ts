import { NextRequest, NextResponse } from 'next/server'
import { auth, currentUser, clerkClient } from '@clerk/nextjs/server'
import { parseBuyerGender } from '@/lib/tickets/buyer'

export const runtime = 'nodejs'

type PrivateMeta = {
  gender?: string
  birthday?: string
  instagram?: string
  tiktok?: string
}

function getMeta(user: Awaited<ReturnType<typeof currentUser>>): PrivateMeta {
  return (user?.privateMetadata ?? {}) as PrivateMeta
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ customer: null })

  const user = await currentUser()
  if (!user) return NextResponse.json({ customer: null })

  const meta = getMeta(user)
  const email = user.emailAddresses[0]?.emailAddress ?? ''
  const firstName = user.firstName ?? ''
  const lastName = user.lastName ?? ''
  const name = [firstName, lastName].filter(Boolean).join(' ')
  const phone = (user.phoneNumbers[0]?.phoneNumber ?? '') as string
  const gender = parseBuyerGender(meta.gender)

  return NextResponse.json({
    customer: {
      name,
      email,
      phone,
      gender: gender && gender !== 'invalid' ? gender : null,
      birthday: meta.birthday ?? null,
      instagram: meta.instagram ?? null,
      tiktok: meta.tiktok ?? null,
    },
  })
}

export async function PATCH(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const body = await req.json().catch(() => ({})) as {
    gender?: string
    birthday?: string | null
    instagram?: string | null
    tiktok?: string | null
  }

  const update: PrivateMeta = {}

  if (body.gender !== undefined) {
    const gender = parseBuyerGender(body.gender)
    if (!gender || gender === 'invalid') {
      return NextResponse.json({ error: 'Invalid gender' }, { status: 400 })
    }
    update.gender = gender
  }

  if (body.birthday !== undefined) {
    if (body.birthday && !/^\d{4}-\d{2}-\d{2}$/.test(body.birthday)) {
      return NextResponse.json({ error: 'Invalid birthday' }, { status: 400 })
    }
    update.birthday = body.birthday ?? undefined
  }

  if (body.instagram !== undefined) {
    update.instagram = body.instagram?.replace(/^@/, '').trim() || undefined
  }

  if (body.tiktok !== undefined) {
    update.tiktok = body.tiktok?.replace(/^@/, '').trim() || undefined
  }

  const client = await clerkClient()
  await client.users.updateUserMetadata(userId, {
    privateMetadata: update,
  })

  return NextResponse.json({ ok: true })
}
