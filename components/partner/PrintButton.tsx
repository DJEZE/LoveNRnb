'use client'

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-lg border border-zinc-700 px-3 py-2 font-body text-xs print:hidden">
      Download PDF
    </button>
  )
}
