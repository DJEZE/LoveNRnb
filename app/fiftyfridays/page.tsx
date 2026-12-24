import { FiftyFridaysPage } from '@/components/fiftyfridays/PublicPage'
import { publicFridays, publicNight } from '@/lib/fiftyfridays/public'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const { fridays } = await publicFridays()
  const next = fridays.find((f) => f.open) ?? fridays[0]
  return <FiftyFridaysPage fridays={fridays} night={next ? await publicNight(next) : null} />
}
