'use client'

import { useId } from 'react'
import { CHECKOUT_GENDERS, GENDER_LABELS } from '@/lib/tickets/buyer'

export function GenderField({
  value,
  onChange,
  error,
}: {
  value: string
  onChange: (value: string) => void
  error?: string | null
}) {
  const name = useId()
  const errorId = useId()
  return (
    <fieldset
      className="min-w-0 border-0 p-0"
      data-checkout-field="gender"
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="mb-1 font-body text-[10px] uppercase tracking-[0.16em] text-white/50">Gender</legend>
      <div data-testid="gender-field" className="grid grid-cols-3 gap-1">
        {CHECKOUT_GENDERS.map((option) => {
          const selected = value === option
          return (
            <label
              key={option}
              className={`flex min-h-10 cursor-pointer items-center justify-center px-1 py-1 text-center font-body text-[11px] leading-tight focus-within:outline focus-within:outline-1 focus-within:outline-white ${
                selected ? 'bg-white text-black' : 'border border-white/20 text-white/80'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={selected}
                required
                onChange={() => onChange(option)}
                className="sr-only"
              />
              {GENDER_LABELS[option]}
            </label>
          )
        })}
      </div>
      {error ? <p id={errorId} className="mt-1 font-body text-xs text-gold" role="alert">{error}</p> : null}
    </fieldset>
  )
}
