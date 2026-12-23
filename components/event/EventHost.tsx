import { BadgeCheck } from 'lucide-react'
import { hostNames, POWERED_BY, type EventHosts } from '@/lib/hosts/label'

/** "Hosted by …" — one component so the event page, cards and checkout always say the same thing. */
export function EventHost({ hosts, variant = 'inline', poweredBy = false, className = '' }: { hosts: EventHosts; variant?: 'inline' | 'line'; poweredBy?: boolean; className?: string }) {
  const names = hostNames(hosts)
  if (!names) return poweredBy ? <p className={`font-body text-[11px] text-white/45 ${className}`}>{POWERED_BY}</p> : null
  if (variant === 'line') {
    return (
      <p className={`font-body text-xs text-white/60 ${className}`}>
        Hosted by <span className="text-white">{names}</span>
        {poweredBy ? <span className="text-white/40"> · {POWERED_BY}</span> : null}
      </p>
    )
  }
  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      <p className="truncate font-body text-sm text-white"><span className="text-white/55">Hosted by </span>{names}</p>
      <span className="inline-flex text-gold" title="Verified host">
        <BadgeCheck size={16} aria-hidden />
        <span className="sr-only">Verified host</span>
      </span>
    </div>
  )
}
