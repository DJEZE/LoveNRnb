'use client'

import { SignInButton, UserButton, useUser } from '@clerk/nextjs'
import { UserCircle } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCompleteRegistration } from '@/components/meta/MetaCompleteRegistration'
import { MarketingConsentNotice } from '@/components/legal/MarketingConsentNotice'

export function ClerkAccountButtons({
  variant,
  onNavigate,
}: {
  variant: 'desktop' | 'mobile'
  onNavigate?: () => void
}) {
  const { isSignedIn } = useUser()
  const pathname = usePathname()
  useCompleteRegistration()

  if (variant === 'desktop') {
    if (isSignedIn) {
      return (
        <>
          <Link
            href="/account/tickets"
            className="font-body text-xs font-medium uppercase tracking-[0.15em] text-white/60 hover:text-white transition-colors duration-150"
          >
            My Tickets
          </Link>
          <UserButton userProfileUrl="/account" appearance={{ elements: { avatarBox: 'w-8 h-8' } }} />
        </>
      )
    }
    return (
      <div className="flex flex-col items-end gap-1">
        <SignInButton mode="modal" forceRedirectUrl={pathname}>
          <button className="inline-flex items-center gap-1.5 h-9 px-3 font-body text-xs uppercase tracking-[0.12em] text-white/70 border border-white/20 hover:text-white hover:border-white/50 transition-colors">
            <UserCircle size={14} />
            Sign in
          </button>
        </SignInButton>
        <MarketingConsentNotice className="max-w-[16rem] text-right" />
      </div>
    )
  }

  if (isSignedIn) {
    return (
      <div className="flex flex-col items-center gap-4">
        <Link
          href="/account/tickets"
          onClick={onNavigate}
          className="font-display font-black text-2xl uppercase text-white hover:text-gold transition-colors"
        >
          My Tickets
        </Link>
        <UserButton userProfileUrl="/account" appearance={{ elements: { avatarBox: 'w-10 h-10' } }} />
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <SignInButton mode="modal" forceRedirectUrl={pathname}>
        <button
          onClick={onNavigate}
          className="inline-flex items-center gap-2 h-12 px-6 font-body text-sm uppercase tracking-widest text-white/70 border border-white/20 hover:text-white hover:border-white/60 transition-colors"
        >
          <UserCircle size={16} />
          Sign In
        </button>
      </SignInButton>
      <MarketingConsentNotice className="max-w-xs text-center" onTermsClick={onNavigate} />
    </div>
  )
}
