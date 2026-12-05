export type ConfirmationSource = 'user-click' | 'upload' | 'rehydrate'

/**
 * Founder confirmation changes only when the admin clicks that control.
 * An image upload, a blob response, or a later rehydrate of server data leaves it as it was.
 */
export function founderConfirmedAfter(
  current: boolean,
  source: ConfirmationSource,
  checked?: boolean,
): boolean {
  if (source !== 'user-click') return current
  return checked === true
}

/** Append URL strings from an upload. Any other fields on the response are ignored. */
export function imageUrlsAfterUpload(current: readonly string[], uploaded: unknown): string[] {
  if (!Array.isArray(uploaded)) return [...current]
  const urls = uploaded.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
  return [...current, ...urls]
}
