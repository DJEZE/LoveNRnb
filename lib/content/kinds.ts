/** Content labels. No database code here, so admin browser pages can import it. */

export const CONTENT_SITES = ['lovenrnb', 'offthewall', 'closequarterz', 'fiftyhospitality', 'djeze'] as const
export type ContentSite = (typeof CONTENT_SITES)[number]
export const CONTENT_SITE_LABEL: Record<ContentSite, string> = { lovenrnb: 'LoveNRnB', offthewall: 'OFFTHEWALL', closequarterz: 'CloseQuarterz', fiftyhospitality: 'Fifty Hospitality', djeze: 'DJEZE' }
export const CONTENT_KINDS = ['recap', 'gallery', 'video', 'artist_session', 'dj_session', 'article', 'portfolio', 'accomplishment', 'press', 'featured_event', 'announcement'] as const
export type ContentKind = (typeof CONTENT_KINDS)[number]
export const CONTENT_KIND_LABEL: Record<ContentKind, string> = {
  recap: 'Event recap', gallery: 'Photo gallery', video: 'Video', artist_session: 'Artist session', dj_session: 'DJ session',
  article: 'Founder article', portfolio: 'Portfolio project', accomplishment: 'Accomplishment', press: 'Press coverage',
  featured_event: 'Featured event', announcement: 'Announcement',
}

export type ContentItem = {
  id: string; sites: ContentSite[]; kind: ContentKind; title: string; summary: string | null; body: string | null
  imageUrls: string[]; videoUrl: string | null; linkUrl: string | null; eventId: string | null
  published: boolean; publishedAt: Date | null; sortOrder: number
}

