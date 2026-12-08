import Link from 'next/link'

export function CQFooter() {
  return (
    <footer className="border-t border-white/[0.06] mt-32">
      <div className="max-w-7xl mx-auto px-4 py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-16">

          {/* Brand */}
          <div>
            <p className="font-display text-xs uppercase tracking-[0.3em] text-white mb-3">
              Close<span className="text-cq">Quarterz</span>
            </p>
            <p className="font-body text-sm text-white/40 leading-relaxed max-w-xs">
              Music up close. An intimate platform for independent artists, DJs and the culture.
            </p>
          </div>

          {/* Navigate */}
          <div>
            <p className="font-body text-2xs uppercase tracking-[0.2em] text-white/30 mb-5">Navigate</p>
            <ul className="space-y-3">
              {[
                { href: '/closequarterz/sessions', label: 'Live Sessions' },
                { href: '/closequarterz/dj-sets', label: 'DJ Sets' },
                { href: '/closequarterz/artists', label: 'Artists' },
                { href: '/closequarterz/discover', label: 'Discover' },
                { href: '/closequarterz/upcoming', label: 'Upcoming' },
              ].map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className="font-body text-sm text-white/50 hover:text-white transition-colors">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Connect */}
          <div>
            <p className="font-body text-2xs uppercase tracking-[0.2em] text-white/30 mb-5">Connect</p>
            <ul className="space-y-3">
              {[
                { href: '/closequarterz/submit', label: 'Submit Your Music' },
                { href: '/closequarterz/partnerships', label: 'Partnerships' },
                { href: '/closequarterz/about', label: 'About' },
                { href: '/', label: 'LoveNRnB' },
              ].map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className="font-body text-sm text-white/50 hover:text-white transition-colors">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-white/[0.06] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <p className="font-body text-xs text-white/20">
            © {new Date().getFullYear()} Close Quarterz · A{' '}
            <Link href="/" className="hover:text-white/40 transition-colors">LoveNRnB</Link>{' '}
            property
          </p>
          <div className="flex gap-6">
            <Link href="/privacy-policy" className="font-body text-xs text-white/20 hover:text-white/40 transition-colors">Privacy</Link>
            <Link href="/terms" className="font-body text-xs text-white/20 hover:text-white/40 transition-colors">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
