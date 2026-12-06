import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { AccountSidebar } from '@/components/account/AccountSidebar'

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const { userId } = await auth()

  if (!userId) {
    const h = await headers()
    const pathname = h.get('x-pathname') ?? '/account'
    const redirectUrl = encodeURIComponent(`https://www.lovenrnb.com${pathname}`)
    redirect(`https://accounts.lovenrnb.com/sign-in?redirect_url=${redirectUrl}`)
  }

  const user = await currentUser()
  const initial = (user?.firstName?.[0] ?? user?.emailAddresses[0]?.emailAddress?.[0] ?? '?').toUpperCase()
  const displayName = user?.firstName ?? 'Account'
  const email = user?.emailAddresses[0]?.emailAddress ?? ''

  return (
    <div className="flex min-h-screen bg-zinc-950 text-white">
      <AccountSidebar initial={initial} displayName={displayName} email={email} />
      <main className="min-w-0 flex-1 overflow-auto pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        {children}
      </main>
    </div>
  )
}
