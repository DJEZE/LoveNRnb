'use client'

import { PLAN_SECTIONS, PLAN_VIEWBOX, TONES, type PlanSection } from '@/lib/fiftyfridays/config'

export type PlanState = { enabled: boolean; mark?: 'selected' | 'taken' | 'dim'; label: string; badge?: string }

/** A booth drawn as three sides, open where you walk in. */
function booth(p: PlanSection): string {
  const t = p.tone === 'green' ? 24 : 19
  const { x, y, w, h } = p
  const [r, b] = [x + w, y + h]
  if (p.open === 'down') return `M${x} ${b}V${y}H${r}V${b}H${r - t}V${y + t}H${x + t}V${b}Z`
  if (p.open === 'up') return `M${x} ${y}V${b}H${r}V${y}H${r - t}V${b - t}H${x + t}V${y}Z`
  if (p.open === 'right') return `M${r} ${y}H${x}V${b}H${r}V${b - t}H${x + t}V${y + t}H${r}Z`
  return `M${x} ${y}H${r}V${b}H${x}V${b - t}H${r - t}V${y + t}H${x}Z`
}
function labelAt(p: PlanSection): [number, number] {
  const t = p.tone === 'green' ? 24 : 19
  if (p.open === 'down') return [p.x + p.w / 2, p.y + t + (p.h - t) / 2 + 2]
  if (p.open === 'up') return [p.x + p.w / 2, p.y + (p.h - t) / 2]
  if (p.open === 'right') return [p.x + t + (p.w - t) / 2 + 2, p.y + p.h / 2]
  return [p.x + (p.w - t) / 2 - 1, p.y + p.h / 2]
}

/** The Supreme room, traced from the venue's floor plan. Used on the booking page and in the admin. */
export function FloorPlan({ states, onPick }: { states: Record<string, PlanState>; onPick?: (code: string) => void }) {
  const v = PLAN_VIEWBOX
  const text = { fill: '#fff', fillOpacity: 0.6, fontSize: 15, textAnchor: 'middle' as const, letterSpacing: 2.5 }
  return (
    <svg viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} className="block h-auto w-full select-none font-body" role="group" aria-label="Supreme floor plan. Pick a section.">
      <g fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={2}>
        <path d="M730 482H134V1115" /><path d="M134 599H323V482" /><path d="M258 641V1086" strokeWidth={3} /><path d="M351 641V1086" strokeWidth={3} />
        <rect x={786} y={596} width={121} height={527} /><rect x={159} y={769} width={73} height={178} fill="#fff" fillOpacity={0.06} />
      </g>
      <text {...text} x={229} y={546}>BATHROOMS</text>
      <text {...text} x={826} y={505}>ENTRANCE</text>
      <path d="M814 520l12 10 12-10M814 533l12 10 12-10" fill="none" stroke="#fff" strokeOpacity={0.8} strokeWidth={3} />
      <text {...text} x={847} y={855}>BAR AREA</text>
      <text {...text} x={566} y={861} fontSize={20}>DANCE FLOOR</text>
      <text {...text} transform="translate(201 858) rotate(-90)">DJ BOOTH</text>
      {PLAN_SECTIONS.map((p) => {
        const st = states[p.code] ?? { enabled: false, mark: 'taken' as const, label: `Section ${p.code}` }
        const [lx, ly] = labelAt(p)
        const selected = st.mark === 'selected'
        const faded = st.mark === 'taken' || st.mark === 'dim'
        const go = () => { if (st.enabled) onPick?.(p.code) }
        return (
          <g
            key={p.code} role={onPick ? 'button' : undefined} tabIndex={onPick && st.enabled ? 0 : undefined} aria-disabled={onPick ? !st.enabled : undefined} aria-pressed={onPick ? selected : undefined} aria-label={st.label}
            onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } }}
            className={`outline-none [&:focus-visible>rect]:stroke-white ${onPick && st.enabled ? 'cursor-pointer' : ''}`}
          >
            <title>{st.label}</title>
            <rect x={p.x - 3} y={p.y - 3} width={p.w + 6} height={p.h + 6} fill={selected ? '#fff' : 'transparent'} stroke="transparent" strokeWidth={3} />
            <path d={booth(p)} fill={TONES[p.tone].fill} fillOpacity={faded ? 0.18 : 1} />
            <text x={lx} y={ly} dominantBaseline="central" textAnchor="middle" fontSize={20} fontWeight={700} fill={selected ? '#000' : '#fff'} fillOpacity={faded ? 0.4 : 1}>{p.code}</text>
            {st.mark === 'taken' && !st.badge ? <path d={`M${lx - 15} ${ly}H${lx + 15}`} stroke="#fff" strokeOpacity={0.75} strokeWidth={2} /> : null}
            {st.badge ? <circle cx={p.x + p.w - 4} cy={p.y + 4} r={8} fill={st.badge} stroke="#000" strokeWidth={2} /> : null}
          </g>
        )
      })}
    </svg>
  )
}

export function PlanKey() {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-2 font-body text-sm text-white/80 sm:flex sm:flex-wrap">
      {(['blue', 'orange', 'purple', 'green'] as const).map((t) => (
        <li key={t} className="flex items-center gap-2"><span className="h-3.5 w-3.5 shrink-0" style={{ background: TONES[t].fill }} />{TONES[t].label}</li>
      ))}
    </ul>
  )
}
