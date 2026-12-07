import { leadForPath } from './events'
import { trackLead } from './pixel'

/** Successful on-site email capture. Params are the form name only. */
export function reportLead(contentName: string): void {
  try {
    if (typeof window === 'undefined') return
    if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') return
    const lead = leadForPath({
      contentName,
      pathname: window.location.pathname,
      uuid: crypto.randomUUID(),
    })
    if (!lead) return
    trackLead(lead.params, lead.eventId)
  } catch {
    // A pixel failure must not block the form.
  }
}
