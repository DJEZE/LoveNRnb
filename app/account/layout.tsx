import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { AccountSidebar } from '@/components/account/AccountSidebar'
import { AppClerkProvider } from '@/components/AppClerkProvider'

export default async function AccountLayout({ children }: { children: ReactNode }) {
  let userId: string | null = null
  try {
    const authResult = await auth()
    userId = authResult.userId
  } catch {
    // auth() failed — treat as unauthenticated
  }

  if (!userId) {
    const h = await headers()
    const pathname = h.get('x-pathname') ?? '/account'
    redirect(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`)
  }

  let initial = '?'
  let displayName = 'Account'
  let email = ''
  try {
    const user = await currentUser()
    initial = (user?.firstName?.[0] ?? user?.emailAddresses[0]?.emailAddress?.[0] ?? '?').toUpperCase()
    displayName = user?.firstName ?? 'Account'
    email = user?.emailAddresses[0]?.emailAddress ?? ''
  } catch { /* currentUser() failed — render with defaults */ }

  return (
    <AppClerkProvider>
      <div className="flex min-h-screen bg-zinc-950 text-white">
        <AccountSidebar initial={initial} displayName={displayName} email={email} />
        <main className="min-w-0 flex-1 overflow-auto pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
          {children}
        </main>
      </div>
    </AppClerkProvider>
  )
}
