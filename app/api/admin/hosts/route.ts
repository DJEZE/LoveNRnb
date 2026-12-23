import { revalidateTag } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { loadHosts, saveHost } from '@/lib/hosts/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  if (!(await verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? ''))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json({ hosts: await loadHosts() })
}

export async function POST(req: NextRequest) {
  if (!(await verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? ''))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const text = (k: string, max = 500) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) || null : null)
  const name = text('name', 80)
  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  const url = (k: string) => {
    const v = text(k, 500)
    return v && /^https:\/\//.test(v) ? v : null
  }
  try {
    const id = await saveHost({
      id: text('id', 80), name, slug: text('slug', 60), brandSlug: text('brandSlug', 60), logoUrl: url('logoUrl'),
      description: text('description', 1000), websiteUrl: url('websiteUrl'), supportEmail: text('supportEmail', 200), active: b.active !== false,
    })
    revalidateTag('public-events')
    revalidateTag('public-event-by-slug')
    return NextResponse.json({ ok: true, id })
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not save'
    return NextResponse.json({ error: /unique|duplicate/i.test(msg) ? 'That link name is taken' : /does not exist/i.test(msg) ? 'Run the event hosts SQL in Neon first' : msg }, { status: 400 })
  }
}
