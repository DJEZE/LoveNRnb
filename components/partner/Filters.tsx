export function EventFiltersForm({ action, venueId, multi, values, seriesOptions }: { action: string; venueId: string; multi: boolean; values: Record<string, string | undefined>; seriesOptions: string[] }) {
  const input = 'rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-body text-sm text-white'
  return (
    <form method="get" action={action} className="mb-5 flex flex-wrap items-end gap-2">
      {multi && <input type="hidden" name="venue" value={venueId} />}
      <label className="flex flex-col gap-1 font-body text-[11px] uppercase tracking-[0.12em] text-zinc-500">Show
        <select name="phase" defaultValue={values.phase ?? 'all'} className={input}>
          <option value="all">All</option><option value="upcoming">Upcoming</option><option value="live">Live</option><option value="past">Past</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 font-body text-[11px] uppercase tracking-[0.12em] text-zinc-500">Series
        <select name="series" defaultValue={values.series ?? ''} className={input}>
          <option value="">All series</option>
          {seriesOptions.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 font-body text-[11px] uppercase tracking-[0.12em] text-zinc-500">Event name
        <input name="q" defaultValue={values.q ?? ''} placeholder="Search" className={input} />
      </label>
      <label className="flex flex-col gap-1 font-body text-[11px] uppercase tracking-[0.12em] text-zinc-500">From
        <input type="date" name="from" defaultValue={values.from ?? ''} className={input} />
      </label>
      <label className="flex flex-col gap-1 font-body text-[11px] uppercase tracking-[0.12em] text-zinc-500">To
        <input type="date" name="to" defaultValue={values.to ?? ''} className={input} />
      </label>
      <label className="flex flex-col gap-1 font-body text-[11px] uppercase tracking-[0.12em] text-zinc-500">Month
        <input type="month" name="month" defaultValue={values.month ?? ''} className={input} />
      </label>
      <label className="flex flex-col gap-1 font-body text-[11px] uppercase tracking-[0.12em] text-zinc-500">Year
        <input name="year" inputMode="numeric" pattern="\d{4}" defaultValue={values.year ?? ''} placeholder="2026" className={`${input} w-24`} />
      </label>
      <button className="rounded-lg bg-white px-4 py-2 font-body text-sm font-semibold text-black">Apply</button>
    </form>
  )
}
