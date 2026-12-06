import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function BuyEventRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams])
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === 'string') query.set(key, value)
    else if (Array.isArray(value)) {
      for (const item of value) query.append(key, item)
    }
  }
  const qs = query.toString()
  redirect(`/e/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}`)
}
