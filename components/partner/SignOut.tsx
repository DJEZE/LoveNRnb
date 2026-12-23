'use client'

import { useClerk } from '@clerk/nextjs'

export function PartnerSignOut() {
  const { signOut } = useClerk()
  return (
    <button type="button" onClick={() => signOut({ redirectUrl: '/' })} className="font-body text-xs uppercase tracking-[0.15em] text-zinc-400 hover:text-white">
      Log out
    </button>
  )
}
