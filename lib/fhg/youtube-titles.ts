/** Real YouTube titles by video id. Public address, no key. Kept for a day; a video that doesn't answer keeps the title we have. */
export async function youtubeTitles(ids: string[], fetchImpl: typeof fetch = fetch): Promise<Record<string, string>> {
  const todo = [...new Set(ids)].slice(0, 200), out: Record<string, string> = {}
  const next = async () => {
    for (let id = todo.shift(); id; id = todo.shift()) {
      try {
        const res = await fetchImpl(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { signal: AbortSignal.timeout(4000), next: { revalidate: 86_400 } } as RequestInit)
        const title = res.ok ? ((await res.json()) as { title?: unknown }).title : null
        if (typeof title === 'string' && title.trim()) out[id] = title.trim().slice(0, 200)
      } catch { /* keep the title we have */ }
    }
  }
  await Promise.all(Array.from({ length: 8 }, next))
  return out
}
