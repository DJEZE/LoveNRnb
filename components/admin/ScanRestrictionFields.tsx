'use client'

import { utcToZonedInput, zonedLocalToUtc } from '@/lib/tickets/zoned-time'

export type ScanRestrictionDraft = {
  enabled: boolean
  opens: string
  cutoff: string
  overrideAllowed: boolean
  message: string
}

export type ScanRestrictionSaved = {
  enabled: boolean
  opensAt: string | null
  cutoffAt: string | null
  overrideAllowed: boolean
  message: string | null
} | null

export function emptyScanDraft(): ScanRestrictionDraft {
  return { enabled: false, opens: '', cutoff: '', overrideAllowed: false, message: '' }
}

export function scanDraftFrom(saved: ScanRestrictionSaved | undefined, timeZone: string): ScanRestrictionDraft {
  if (!saved) return emptyScanDraft()
  return {
    enabled: saved.enabled,
    opens: saved.opensAt ? utcToZonedInput(new Date(saved.opensAt), timeZone) : '',
    cutoff: saved.cutoffAt ? utcToZonedInput(new Date(saved.cutoffAt), timeZone) : '',
    overrideAllowed: saved.overrideAllowed,
    message: saved.message ?? '',
  }
}

/** What the API takes: times converted from the venue's local time to UTC. */
export function scanDraftPayload(draft: ScanRestrictionDraft, timeZone: string): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const opensAt = draft.opens ? zonedLocalToUtc(draft.opens, timeZone) : null
  const cutoffAt = draft.cutoff ? zonedLocalToUtc(draft.cutoff, timeZone) : null
  if ((draft.opens && !opensAt) || (draft.cutoff && !cutoffAt)) return { ok: false, error: 'Enter valid scan times.' }
  if (draft.enabled && !cutoffAt) return { ok: false, error: 'Set a scan cutoff, or turn off time restricted entry.' }
  return {
    ok: true,
    value: {
      enabled: draft.enabled,
      opensAt: opensAt?.toISOString() ?? null,
      cutoffAt: cutoffAt?.toISOString() ?? null,
      overrideAllowed: draft.overrideAllowed,
      message: draft.message.trim() || null,
    },
  }
}

/** "Ticket Scan Restrictions" for one ticket type. Separate from the ticket's sale start/end times. */
export function ScanRestrictionFields({
  draft,
  onChange,
  timeZone,
}: {
  draft: ScanRestrictionDraft
  onChange: (next: ScanRestrictionDraft) => void
  timeZone: string
}) {
  const input = 'mt-1 w-full bg-zinc-800 border border-zinc-600 text-white text-sm px-2 py-1.5'
  return (
    <fieldset className="space-y-2 border border-zinc-700 p-3">
      <legend className="px-1 text-xs uppercase tracking-wider text-zinc-400">Ticket Scan Restrictions</legend>
      <label className="flex items-center gap-2 text-sm text-white">
        <input type="checkbox" checked={draft.enabled} onChange={(e) => onChange({ ...draft, enabled: e.target.checked })} />
        Enable time restricted entry
      </label>
      {draft.enabled ? (
        <>
          <p className="text-[11px] text-zinc-500">Times are in the venue&apos;s time zone ({timeZone}). The whole cutoff minute counts: a 10:30 PM cutoff accepts scans until 10:30:59 PM.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block text-[11px] text-zinc-400">Scan start (optional)
              <input type="datetime-local" value={draft.opens} onChange={(e) => onChange({ ...draft, opens: e.target.value })} className={input} />
            </label>
            <label className="block text-[11px] text-zinc-400">Scan cutoff
              <input type="datetime-local" value={draft.cutoff} onChange={(e) => onChange({ ...draft, cutoff: e.target.value })} className={input} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-white">
            <input type="checkbox" checked={draft.overrideAllowed} onChange={(e) => onChange({ ...draft, overrideAllowed: e.target.checked })} />
            Allow authorized admin override
          </label>
          <label className="block text-[11px] text-zinc-400">Custom expiration message (optional)
            <input value={draft.message} onChange={(e) => onChange({ ...draft, message: e.target.value })} maxLength={300} placeholder="ENTRY WINDOW EXPIRED — This ticket was only valid until 10:30 PM." className={input} />
          </label>
        </>
      ) : null}
    </fieldset>
  )
}
