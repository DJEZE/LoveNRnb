import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { FiftyFridaysPortal } from '@/components/fiftyfridays/Portal'
import { readClerkUserId } from '@/lib/accounts/session'
import { currentViewer } from '@/lib/fiftyfridays/access'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
export const metadata: Metadata = { title: { absolute: 'FIFTY FRIDAYS team' }, robots: { index: false, follow: false } }

export default async function Page({ params, searchParams }: { params: Promise<{ tab?: string[] }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ tab }, q] = await Promise.all([params, searchParams])
  const viewer = await currentViewer()
  if (!viewer) {
    if (!await readClerkUserId()) redirect('/sign-in?redirect_url=/fiftyfridays/team')
    return <main className="grid min-h-screen place-content-center bg-black p-6 text-center font-body text-white"><h1 className="font-display text-4xl font-black uppercase">No team access</h1><p className="mt-3 max-w-sm text-white/75">Sign in with the email your invite was sent to, or ask FIFTY FRIDAYS to add you.</p><Link className="mt-5 underline" href="/account">Your account</Link></main>
  }
  return <main className="min-h-screen bg-zinc-950"><FiftyFridaysPortal viewer={viewer} base="/fiftyfridays/team" tab={tab?.[0]} q={q} /></main>
}
