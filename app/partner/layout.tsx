import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { AppClerkProvider } from '@/components/AppClerkProvider'

export const metadata: Metadata = { title: 'Venue Partner Dashboard', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default function PartnerLayout({ children }: { children: ReactNode }) {
  return (
    <AppClerkProvider>
      <div className="min-h-screen bg-zinc-950 text-white">{children}</div>
    </AppClerkProvider>
  )
}
