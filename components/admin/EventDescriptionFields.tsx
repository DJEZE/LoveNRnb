'use client'

import { useId } from 'react'
import {
  LONG_DESCRIPTION_MAX,
  SHORT_DESCRIPTION_MAX,
  longDescriptionError,
  shortDescriptionError,
} from '@/lib/admin/tickets'

export function EventDescriptionFields({
  description,
  longDescription,
  onDescriptionChange,
  onLongDescriptionChange,
  variant,
}: {
  description: string
  longDescription: string
  onDescriptionChange: (value: string) => void
  onLongDescriptionChange: (value: string) => void
  variant: 'create' | 'edit'
}) {
  const shortId = useId()
  const longId = useId()
  const shortCountId = useId()
  const longCountId = useId()
  const shortErrorId = useId()
  const longErrorId = useId()
  const shortError = shortDescriptionError(description)
  const longError = longDescriptionError(longDescription)
  const create = variant === 'create'
  const labelClass = create
    ? 'mb-1.5 flex items-baseline justify-between gap-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500'
    : 'mb-1 flex items-baseline justify-between gap-3 text-xs uppercase tracking-wider text-zinc-400'
  const fieldClass = create
    ? 'w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-base leading-relaxed text-white placeholder-zinc-600 focus:border-zinc-600 focus:outline-none'
    : 'w-full border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-base leading-relaxed text-white placeholder-zinc-600 focus:border-[#CC0000] focus:outline-none'

  return (
    <div className={create ? 'mb-6 space-y-4' : 'space-y-4'}>
      <div>
        <label htmlFor={shortId} className={labelClass}>
          <span>Short description</span>
          <span id={shortCountId} className={`tabular-nums ${shortError ? 'text-red-400' : 'text-zinc-500'}`}>
            {description.length}/{SHORT_DESCRIPTION_MAX}
          </span>
        </label>
        <textarea
          id={shortId}
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          maxLength={description.length > SHORT_DESCRIPTION_MAX ? description.length : SHORT_DESCRIPTION_MAX}
          rows={3}
          placeholder="A one- or two-sentence summary"
          aria-describedby={shortError ? `${shortCountId} ${shortErrorId}` : shortCountId}
          aria-invalid={shortError ? true : undefined}
          className={`${fieldClass} resize-y`}
        />
        {shortError ? (
          <p id={shortErrorId} role="alert" className="mt-1.5 text-sm text-red-400">{shortError}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor={longId} className={labelClass}>
          <span>Full description</span>
          <span id={longCountId} className={`tabular-nums ${longError ? 'text-red-400' : 'text-zinc-500'}`}>
            {longDescription.length}/{LONG_DESCRIPTION_MAX}
          </span>
        </label>
        <textarea
          id={longId}
          value={longDescription}
          onChange={(event) => onLongDescriptionChange(event.target.value)}
          maxLength={longDescription.length > LONG_DESCRIPTION_MAX ? longDescription.length : LONG_DESCRIPTION_MAX}
          rows={8}
          placeholder="Lineup, what to expect, and anything guests should know"
          aria-describedby={longError ? `${longCountId} ${longErrorId}` : longCountId}
          aria-invalid={longError ? true : undefined}
          className={`${fieldClass} min-h-[10rem] resize-y`}
        />
        {longError ? (
          <p id={longErrorId} role="alert" className="mt-1.5 text-sm text-red-400">{longError}</p>
        ) : null}
      </div>
    </div>
  )
}
