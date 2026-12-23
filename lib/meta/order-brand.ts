import { getPrisma } from '@/lib/tickets/db'
import { displayHosts } from '@/lib/hosts/label'
import { loadOneEventHosts } from '@/lib/hosts/store'
import { metaBrandParams, sourceDomain, type MetaBrandParams } from './brand-params'

/** Brand tags for one order's Meta Purchase (browser and server send the same ones). Empty on any error. */
export async function orderBrandParams(orderId: string): Promise<MetaBrandParams> {
  try {
    const order = await getPrisma().order.findUnique({
      where: { id: orderId },
      select: { utmSource: true, utmMedium: true, event: { select: { id: true, name: true, brand: true, venue: { select: { name: true, city: true } } } } },
    })
    if (!order) return {}
    const hosts = displayHosts(await loadOneEventHosts(order.event.id), order.event.brand)
    return metaBrandParams({
      hostName: hosts.primary?.name, hostSlug: hosts.primary?.slug, eventId: order.event.id, eventName: order.event.name,
      city: order.event.venue.city, venue: order.event.venue.name, source: sourceDomain(order.utmSource, order.utmMedium),
    })
  } catch {
    return {}
  }
}
