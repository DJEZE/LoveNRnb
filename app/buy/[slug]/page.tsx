import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default function BuyEventRedirect({
  params,
  searchParams,
}: {
  params: { slug: string }
  searchParams: Record<string, string | string[] | undefined>
}) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === 'string') query.set(key, value)
    else if (Array.isArray(value)) {
      for (const item of value) query.append(key, item)
    }
  }
  const qs = query.toString()
  redirect(`/e/${encodeURIComponent(params.slug)}${qs ? `?${qs}` : ''}`)
}
