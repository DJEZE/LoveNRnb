import { SAMPLE_BANNER } from '@/lib/tickets/config'

export function SampleBanner() {
  return (
    <div role="status" className="bg-white text-black px-4 py-3 font-body text-sm font-semibold">
      {SAMPLE_BANNER}
    </div>
  )
}
