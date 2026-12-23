import Link from 'next/link'
import type { ReactNode } from 'react'
import { PartnerSignOut } from './SignOut'
import { withVenue, type PartnerContext } from '@/lib/partners/context'

const NAV = [
  { href: '/partner', label: 'Overview' },
  { href: '/partner/events', label: 'Events' },
  { href: '/partner/tickets', label: 'Ticket Analytics' },
  { href: '/partner/attendance', label: 'Attendance' },
  { href: '/partner/revenue', label: 'Revenue' },
  { href: '/partner/settlements', label: 'Settlements' },
  { href: '/partner/account', label: 'Account Settings' },
]

export function PartnerShell({ ctx, active, title, children, actions }: { ctx: PartnerContext; active: string; title: string; children: ReactNode; actions?: ReactNode }) {
  const multi = ctx.venues.length > 1
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div className="flex items-center gap-4">
          {ctx.venue.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ctx.venue.logoUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#CC0000] font-display text-xl font-black uppercase">{ctx.venue.name.slice(0, 1)}</div>
          )}
          <div>
            <p className="font-body text-[11px] uppercase tracking-[0.2em] text-zinc-500">Venue Partner · LoveNRnB Ticketing</p>
            <h1 className="font-display text-2xl font-black uppercase leading-tight">{ctx.venue.name}</h1>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {multi && (
            <nav className="flex gap-2">
              {ctx.venues.map((v) => (
                <Link key={v.id} href={`/partner?venue=${encodeURIComponent(v.id)}`} className={`rounded-full px-3 py-1 font-body text-xs ${v.id === ctx.venue.venueId ? 'bg-white text-black' : 'bg-zinc-900 text-zinc-300'}`}>{v.name}</Link>
              ))}
            </nav>
          )}
          <PartnerSignOut />
        </div>
      </header>
      <nav className="-mx-4 mb-6 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Partner">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={withVenue(item.href, ctx.venue.venueId, multi)}
            className={`whitespace-nowrap rounded-full px-4 py-2 font-body text-sm ${active === item.href ? 'bg-[#CC0000] text-white' : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-xl font-black uppercase">{title}</h2>
        {actions}
      </div>
      {children}
    </div>
  )
}

export function NoAccess() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-2xl font-black uppercase">No venue access</h1>
      <p className="font-body text-sm text-zinc-400">This account isn&apos;t linked to a venue. Sign in with the email address your invite was sent to, or ask LoveNRnB to invite you.</p>
      <div className="flex gap-4"><Link href="/account?tickets=1" className="font-body text-sm underline">My tickets</Link><PartnerSignOut /></div>
    </div>
  )
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'warn' }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-4">
      <p className="font-body text-[11px] uppercase tracking-[0.15em] text-zinc-500">{label}</p>
      <p className={`mt-1 font-display text-2xl font-black ${tone === 'good' ? 'text-emerald-400' : tone === 'warn' ? 'text-amber-400' : 'text-white'}`}>{value}</p>
      {hint ? <p className="mt-1 font-body text-xs text-zinc-500">{hint}</p> : null}
    </div>
  )
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">{children}</div>
}

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title ? <h3 className="font-body text-xs font-semibold uppercase tracking-[0.15em] text-zinc-400">{title}</h3> : <span />}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

/** Horizontal bars. Values are pre-formatted by the caller. */
export function Bars({ rows, empty = 'No data yet' }: { rows: { label: string; value: number; display?: string }[]; empty?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  if (rows.length === 0 || max === 0) return <p className="font-body text-sm text-zinc-500">{empty}</p>
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 font-body text-xs">
          <span className="truncate text-zinc-400" title={r.label}>{r.label}</span>
          <span className="h-3 overflow-hidden rounded-full bg-zinc-800"><span className="block h-full rounded-full bg-[#CC0000]" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="tabular-nums text-zinc-200">{r.display ?? r.value.toLocaleString()}</span>
        </li>
      ))}
    </ul>
  )
}

/** Vertical columns (e.g. sales by hour). */
export function Columns({ values, labels, empty = 'No data yet' }: { values: number[]; labels: string[]; empty?: string }) {
  const max = Math.max(0, ...values)
  if (max === 0) return <p className="font-body text-sm text-zinc-500">{empty}</p>
  return (
    <div>
      <div className="flex h-32 items-end gap-[3px]">
        {values.map((v, i) => (
          <div key={i} className="flex-1 rounded-t bg-[#CC0000]/85" style={{ height: `${Math.max(v > 0 ? 4 : 0, (v / max) * 100)}%` }} title={`${labels[i]}: ${v}`} />
        ))}
      </div>
      <div className="mt-1 flex justify-between font-body text-[10px] text-zinc-500"><span>{labels[0]}</span><span>{labels[Math.floor(labels.length / 2)]}</span><span>{labels[labels.length - 1]}</span></div>
    </div>
  )
}

export function Table({ head, rows, empty = 'Nothing here yet' }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  if (rows.length === 0) return <p className="font-body text-sm text-zinc-500">{empty}</p>
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[640px] font-body text-sm">
        <thead>
          <tr className="border-b border-zinc-800 text-left text-[11px] uppercase tracking-[0.12em] text-zinc-500">
            {head.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-zinc-900 last:border-0">
              {r.map((c, j) => <td key={j} className="px-3 py-2.5 tabular-nums text-zinc-200">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'live' }) {
  const cls = { neutral: 'bg-zinc-800 text-zinc-300', good: 'bg-emerald-500/15 text-emerald-300', warn: 'bg-amber-500/15 text-amber-300', bad: 'bg-red-500/15 text-red-300', live: 'bg-[#CC0000] text-white' }[tone]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 font-body text-[11px] font-medium ${cls}`}>{children}</span>
}
