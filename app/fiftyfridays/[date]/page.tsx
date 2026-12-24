import { redirect } from 'next/navigation'
import { FiftyFridaysPage } from '@/components/fiftyfridays/PublicPage'
import { publicFridays, publicNight } from '@/lib/fiftyfridays/public'

export const dynamic = 'force-dynamic'

/** A shareable link to one Friday. A past, canceled or made-up date goes to the main page. */
export default async function Page({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params
  const { fridays } = await publicFridays()
  const f = fridays.find((x) => x.date === date)
  if (!f) redirect('/fiftyfridays')
  return <FiftyFridaysPage fridays={fridays} night={await publicNight(f)} />
}
