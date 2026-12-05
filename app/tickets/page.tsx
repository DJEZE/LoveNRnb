import { redirect } from 'next/navigation'
import { FESTIVAL_TICKETS_HREF } from '@/lib/site-links'

export default function TicketsPage() {
  redirect(FESTIVAL_TICKETS_HREF)
}
