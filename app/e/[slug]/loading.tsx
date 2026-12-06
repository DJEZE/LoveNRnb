export default function EventLoading() {
  return (
    <div className="bg-black min-h-screen">
      {/* Hero skeleton */}
      <div className="h-[60vh] bg-zinc-900 animate-pulse" />
      {/* Content skeleton */}
      <div className="container mx-auto px-6 py-12 max-w-5xl space-y-6">
        <div className="h-4 w-32 rounded bg-zinc-800 animate-pulse" />
        <div className="h-12 w-2/3 rounded bg-zinc-800 animate-pulse" />
        <div className="h-4 w-48 rounded bg-zinc-800 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
          <div className="h-24 rounded-xl bg-zinc-900 animate-pulse" />
          <div className="h-24 rounded-xl bg-zinc-900 animate-pulse" />
        </div>
      </div>
    </div>
  )
}
