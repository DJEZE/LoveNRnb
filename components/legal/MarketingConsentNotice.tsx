import Link from 'next/link'

const TERMS_HREF = '/terms#marketing-emails-and-text-messages'

export function MarketingConsentNotice({
  className = '',
  onTermsClick,
}: {
  className?: string
  onTermsClick?: () => void
}) {
  return (
    <p className={`font-body text-[11px] leading-snug text-white/45 ${className}`} data-testid="marketing-consent-notice">
      By continuing you agree to our{' '}
      <Link
        href={TERMS_HREF}
        onClick={onTermsClick}
        className="text-white/70 underline underline-offset-2 hover:text-white"
      >
        Terms
      </Link>
      , including LoveNRnB event emails and texts. Msg &amp; data rates may apply. Reply STOP to opt out.
    </p>
  )
}
