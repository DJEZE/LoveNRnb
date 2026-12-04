export const AGE_OPTIONS = [21, 18] as const

export type AgeMinimum = (typeof AGE_OPTIONS)[number]

export function formatAgePolicy(age: AgeMinimum): string {
  return `${age}+`
}

/** Accepts only 18, 21, "18", "21", "18+", or "21+". */
export function parseAgeMinimum(value: unknown): AgeMinimum | null {
  if (value === 18 || value === 21) return value
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '18' || trimmed === '18+') return 18
  if (trimmed === '21' || trimmed === '21+') return 21
  return null
}

/** Best existing free-text value. Anything that is not clearly 21 becomes 18. */
export function ageMinimumFromStored(value: unknown): AgeMinimum {
  const exact = parseAgeMinimum(value)
  if (exact) return exact
  const text = typeof value === 'string' ? value : ''
  return /\b21\b/.test(text) ? 21 : 18
}
