import Link from 'next/link'
import Image from 'next/image'

export function OTWFooter() {
  return (
    <footer className="border-t border-white/[0.06] mt-32 bg-black">
      <div className="max-w-7xl mx-auto px-4 py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-16">

          {/* Brand */}
          <div>
            <Image src="/images/offthewall-logo.png" alt="OffTheWall" width={200} height={80} className="h-14 w-auto object-contain mb-4" />
            <p className="font-body text-sm text-white/40 leading-relaxed max-w-xs">
              Bring your swag. Leave your ego. Never be too cool to dance.
            </p>
            <p className="font-body text-xs text-white/25 mt-2">A sister company to LoveNRnB.</p>
          </div>

          {/* Navigate */}
          <div>
            <p className="font-body text-2xs uppercase tracking-[0.2em] text-white/30 mb-5">Navigate</p>
            <ul className="space-y-3">
              {[
                { href: '/offthewall', label: 'Home' },
                { href: '/offthewall/events', label: 'Events' },
                { href: '/offthewall/recap', label: 'Recap' },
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
                { href: 'https://www.instagram.com/offthewallexperience/', label: 'Instagram' },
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
            © {new Date().getFullYear()} OffTheWall · A{' '}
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
