import React from 'react'

export function GettingTickets() {
  return (
    <div role="status" aria-live="polite">
      <div className="mb-6 h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-[#CC0000]" aria-hidden />
      <h1 className="font-display font-black uppercase text-4xl mb-3">Getting your tickets...</h1>
      <p className="font-body text-white/60 text-sm">This usually takes a few seconds.</p>
    </div>
  )
}

export function ConfirmingNotice() {
  return (
    <>
      <div className="inline-block w-12 h-1 bg-[#CC0000] mb-6" />
      <h1 className="font-display font-black uppercase text-5xl mb-4">Confirming</h1>
      <p className="font-body text-white/70 leading-relaxed">
        Tickets are issued once Stripe confirms the payment. This usually takes a few seconds.
        Refresh this page in a moment, or check the email you used at checkout.
      </p>
    </>
  )
}

export function UnauthorizedNotice() {
  return (
    <>
      <div className="inline-block w-12 h-1 bg-[#CC0000] mb-6" />
      <h1 className="font-display font-black uppercase text-5xl mb-4">Can&apos;t show these tickets</h1>
      <p className="font-body text-white/70 leading-relaxed">
        This link doesn&apos;t have access to the tickets. Open the confirmation email, or sign in to the account that bought them.
      </p>
    </>
  )
}

export function ReturnScreen({ phase }: { phase: 'polling' | 'confirming' | 'unauthorized' }) {
  if (phase === 'polling') return <GettingTickets />
  if (phase === 'unauthorized') return <UnauthorizedNotice />
  return <ConfirmingNotice />
}
