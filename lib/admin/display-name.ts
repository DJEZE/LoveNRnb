/** Local part of an admin email, for the home greeting. "eze@lovenrnb.com" → "Eze". */
export function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? ''
  const words = local
    .replace(/[._-]+/g, ' ')
    .split(' ')
    .map((word) => word.trim())
    .filter((word) => word.length > 0)
  if (words.length === 0) return 'there'
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}
