'use client'

export function AddToCalendarButton({ filename, ics }: { filename: string; ics: string }) {
  function download() {
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <button
      type="button"
      onClick={download}
      className="inline-flex h-10 items-center border border-white/20 px-4 font-body text-xs font-semibold uppercase tracking-[0.16em] text-white hover:border-white/50"
    >
      Add to calendar
    </button>
  )
}
