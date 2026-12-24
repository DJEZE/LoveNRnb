import { FLink } from '@/components/fhg/base'
import { btnLine, btnSolid, PageHead } from '@/components/fhg/ui'

export default function NotFound() {
  return <div className="min-h-[80svh]"><PageHead title="Page not found" copy="This page moved or is no longer published."><div className="mt-10 flex flex-wrap gap-3"><FLink href="/" className={btnSolid}>Home</FLink><FLink href="/calendar" className={btnLine}>Upcoming Events</FLink></div></PageHead></div>
}
