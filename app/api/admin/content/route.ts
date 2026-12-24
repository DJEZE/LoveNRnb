import { revalidatePath } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/admin/auth'
import { refreshSite } from '@/lib/fhg/settings'
import { allContent, cleanUrl, CONTENT_KINDS, CONTENT_SITES, deleteContent, saveContent, type ContentKind, type ContentSite } from '@/lib/content/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function admin(req: NextRequest) {
  return verifySession(req.cookies.get(SESSION_COOKIE)?.value ?? '')
}

const PAGES = ['/', '/offthewall', '/offthewall/recap', '/closequarterz', '/fiftyhospitality/recaps', '/djeze', '/djeze/press', '/djeze/journal', '/djeze/portfolio']

export async function GET(req: NextRequest) {
  if (!(await admin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json({ items: await allContent() })
}

export async function POST(req: NextRequest) {
  if (!(await admin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const text = (k: string, max: number) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) || null : null)
  const title = text('title', 200)
  const kind = b.kind as ContentKind
  const sites = (Array.isArray(b.sites) ? b.sites : []).filter((s): s is ContentSite => (CONTENT_SITES as readonly string[]).includes(s as string))
  if (!title) return NextResponse.json({ error: 'Add a title' }, { status: 400 })
  if (!(CONTENT_KINDS as readonly string[]).includes(kind)) return NextResponse.json({ error: 'Pick a type' }, { status: 400 })
  if (sites.length === 0) return NextResponse.json({ error: 'Pick at least one website' }, { status: 400 })
  try {
    const id = await saveContent({
      id: text('id', 80), sites, kind, title, summary: text('summary', 600), body: text('body', 20000),
      imageUrls: (Array.isArray(b.imageUrls) ? b.imageUrls : []).map(cleanUrl).filter((u): u is string => !!u).slice(0, 40),
      videoUrl: cleanUrl(b.videoUrl), linkUrl: cleanUrl(b.linkUrl), eventId: text('eventId', 64),
      published: b.published === true, sortOrder: Math.round(Number(b.sortOrder) || 0),
    })
    for (const p of PAGES) revalidatePath(p)
    refreshSite()
    return NextResponse.json({ ok: true, id })
  } catch (error) {
    const msg = error instanceof Error ? error.message : ''
    return NextResponse.json({ error: /does not exist/.test(msg) ? 'Run the brand content SQL in Neon first' : 'Could not save' }, { status: 400 })
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await admin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = req.nextUrl.searchParams.get('id')
  if (id) await deleteContent(id)
  for (const p of PAGES) revalidatePath(p)
  refreshSite()
  return NextResponse.json({ ok: true })
}
