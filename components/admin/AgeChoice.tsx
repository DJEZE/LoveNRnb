'use client'

import type { AgeMinimum } from '@/lib/tickets/age'

export function AgeChoice({
  value,
  onChange,
}: {
  value: AgeMinimum
  onChange: (age: AgeMinimum) => void
}) {
  return (
    <div>
      <span className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-zinc-500" id="age-restriction-label">
        Age restriction
      </span>
      <div role="radiogroup" aria-labelledby="age-restriction-label" className="grid grid-cols-2 border border-zinc-700">
        {([21, 18] as const).map((age) => {
          const selected = value === age
          return (
            <button
              key={age}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(age)}
              className={`h-11 text-sm font-semibold ${
                selected ? 'bg-white text-black' : 'bg-transparent text-white/70 hover:text-white'
              }`}
            >
              {age}+
            </button>
          )
        })}
      </div>
    </div>
  )
}
