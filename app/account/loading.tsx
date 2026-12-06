export default function AccountLoading() {
  return (
    <div className="px-5 pt-6 pb-10 max-w-2xl space-y-6">
      <div className="space-y-2">
        <div className="h-3 w-20 rounded bg-zinc-800 animate-pulse" />
        <div className="h-8 w-48 rounded bg-zinc-800 animate-pulse" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="h-28 rounded-2xl bg-zinc-900 animate-pulse" />
        <div className="h-28 rounded-2xl bg-zinc-900 animate-pulse" />
      </div>
    </div>
  )
}
