import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE } from '@/lib/admin/auth'
import { getPrisma } from '@/lib/tickets/db'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? ''
  const admin = await verifySession(token)
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await req.json()

  const allowed = ['artistName', 'genre', 'secondaryGenres', 'category', 'instagramUrl', 'isFeatured', 'isPublished', 'isShort']
  const data: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) data[key] = body[key]
  }

  const video = await getPrisma().cQVideo.update({ where: { id }, data })
  return NextResponse.json({ video })
}
