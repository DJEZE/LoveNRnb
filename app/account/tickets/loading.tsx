export default function TicketsLoading() {
  return (
    <div className="px-5 pt-6 pb-10 max-w-2xl space-y-8">
      <div className="space-y-2">
        <div className="h-3 w-20 rounded bg-zinc-800 animate-pulse" />
        <div className="h-8 w-32 rounded bg-zinc-800 animate-pulse" />
      </div>
      {[1, 2].map((i) => (
        <div key={i} className="space-y-3">
          <div className="h-5 w-48 rounded bg-zinc-800 animate-pulse" />
          <div className="h-20 rounded-2xl bg-zinc-900 animate-pulse" />
          <div className="h-20 rounded-2xl bg-zinc-900 animate-pulse" />
        </div>
      ))}
    </div>
  )
}
