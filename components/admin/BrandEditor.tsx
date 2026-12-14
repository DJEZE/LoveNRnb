'use client'

import Link from 'next/link'
import { useState } from 'react'
import { MultiImageUpload } from '@/components/admin/MultiImageUpload'
import type { BrandDoc, DocBlock, DocItem } from '@/lib/brand-doc'

const input = 'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white'
const label = 'mb-1 block text-xs uppercase tracking-wider text-zinc-400'
const btn = 'rounded-full bg-zinc-800 px-3 py-1 text-xs font-semibold text-white disabled:opacity-30'

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item!)
  return next
}

function Field({ name, value, onChange, area }: { name: string; value: string | undefined; onChange: (v: string) => void; area?: boolean }) {
  return (
    <label className="block">
      <span className={label}>{name}</span>
      {area ? <textarea className={input} rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /> : <input className={input} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />}
    </label>
  )
}

export function BrandEditor({ brandKey, initial }: { brandKey: string; initial: BrandDoc }) {
  const [doc, setDoc] = useState<BrandDoc>(initial)
  const [status, setStatus] = useState<{ kind: 'idle' | 'saving' | 'saved' | 'error'; message?: string }>({ kind: 'idle' })
  const [uploading, setUploading] = useState(false)

  const setBlock = (i: number, patch: Partial<DocBlock>) =>
    setDoc((d) => ({ ...d, blocks: d.blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)) }))

  async function save(reset = false) {
    if (reset && !confirm('Reset this page to the original built-in content? Your edits will be replaced.')) return
    setStatus({ kind: 'saving' })
    const res = await fetch(`/api/admin/brands/${brandKey}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(reset ? { reset: true } : { doc }),
    })
    const body = await res.json().catch(() => ({})) as { error?: string; doc?: BrandDoc }
    if (!res.ok) return setStatus({ kind: 'error', message: body.error ?? 'Could not save.' })
    if (body.doc) setDoc(body.doc)
    setStatus({ kind: 'saved', message: 'Saved, live within a minute.' })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 pb-32">
      <div>
        <Link href="/admin/brands" className="text-sm text-zinc-400">← Brand pages</Link>
        <h1 className="mt-2 text-2xl font-bold text-white">{doc.name}</h1>
        <p className="text-sm text-zinc-500">Line breaks in titles show as a new line on the website and as a space in the app. “Accent” is the coloured last line on the website.</p>
      </div>

      <section className="space-y-3 rounded-2xl bg-zinc-900 p-4">
        <h2 className="font-semibold text-white">Hero</h2>
        <Field name="Name" value={doc.name} onChange={(v) => setDoc({ ...doc, name: v })} />
        <Field name="Subtitle (tagline)" value={doc.tagline} onChange={(v) => setDoc({ ...doc, tagline: v })} />
        <Field name="Headline" value={doc.headline} onChange={(v) => setDoc({ ...doc, headline: v })} />
        <Field name="Headline accent (coloured line)" value={doc.headlineAccent} onChange={(v) => setDoc({ ...doc, headlineAccent: v || undefined })} />
        <Field name="App headline (only if different from the website)" value={doc.appHeadline} onChange={(v) => setDoc({ ...doc, appHeadline: v || undefined })} />
        <Field name="Description" area value={doc.intro} onChange={(v) => setDoc({ ...doc, intro: v })} />
        <Field name="Hero image (path or https link)" value={doc.heroImage ?? ''} onChange={(v) => setDoc({ ...doc, heroImage: v || null })} />
        <MultiImageUpload label="Upload a new hero image" images={[]} onUploading={setUploading} onChange={(urls) => setDoc({ ...doc, heroImage: urls[0] ?? doc.heroImage })} />
      </section>

      {doc.blocks.map((b, i) => (
        <section key={`${b.id}-${i}`} className="space-y-3 rounded-2xl bg-zinc-900 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-white">Section: {b.id}</h2>
            <div className="flex gap-1">
              <button type="button" className={btn} disabled={i === 0} onClick={() => setDoc({ ...doc, blocks: move(doc.blocks, i, i - 1) })}>Up</button>
              <button type="button" className={btn} disabled={i === doc.blocks.length - 1} onClick={() => setDoc({ ...doc, blocks: move(doc.blocks, i, i + 1) })}>Down</button>
              <button type="button" className={`${btn} !bg-red-700`} onClick={() => confirm('Remove this section?') && setDoc({ ...doc, blocks: doc.blocks.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          </div>
          <Field name="Tag / subtitle (kicker)" value={b.kicker} onChange={(v) => setBlock(i, { kicker: v || undefined })} />
          <Field name="Extra tag (e.g. date · venue)" value={b.badge} onChange={(v) => setBlock(i, { badge: v || undefined })} />
          <Field name="Title" value={b.title} onChange={(v) => setBlock(i, { title: v || undefined })} />
          <Field name="Title accent (coloured line)" value={b.titleAccent} onChange={(v) => setBlock(i, { titleAccent: v || undefined })} />
          <Field name="Body (blank line between paragraphs)" area value={(b.paragraphs ?? []).join('\n\n')} onChange={(v) => setBlock(i, { paragraphs: v.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) })} />
          <Field name="Chips (comma separated)" value={(b.chips ?? []).join(', ')} onChange={(v) => setBlock(i, { chips: v.split(',').map((c) => c.trim()).filter(Boolean) })} />

          <ListEditor title="Cards / lineup" items={b.items ?? []} onChange={(items) => setBlock(i, { items })} />

          <div>
            <span className={label}>Stats</span>
            {(b.metrics ?? []).map((m, k) => (
              <div key={k} className="mb-2 flex gap-2">
                <input className={input} placeholder="Value" value={m.value} onChange={(e) => setBlock(i, { metrics: (b.metrics ?? []).map((x, j) => (j === k ? { ...x, value: e.target.value } : x)) })} />
                <input className={input} placeholder="Label" value={m.label} onChange={(e) => setBlock(i, { metrics: (b.metrics ?? []).map((x, j) => (j === k ? { ...x, label: e.target.value } : x)) })} />
                <button type="button" className={btn} onClick={() => setBlock(i, { metrics: (b.metrics ?? []).filter((_, j) => j !== k) })}>×</button>
              </div>
            ))}
            <button type="button" className={btn} onClick={() => setBlock(i, { metrics: [...(b.metrics ?? []), { value: '', label: '' }] })}>Add stat</button>
          </div>

          <div>
            <span className={label}>Photos (shown in this order)</span>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(b.images ?? []).map((img, k) => (
                <div key={`${img.src}-${k}`} className="space-y-1 rounded-xl bg-zinc-950 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.src} alt="" className="aspect-square w-full rounded-lg object-contain bg-zinc-900" />
                  <input className={input} placeholder="Alt text" value={img.alt ?? ''} onChange={(e) => setBlock(i, { images: (b.images ?? []).map((x, j) => (j === k ? { ...x, alt: e.target.value } : x)) })} />
                  <div className="flex gap-1">
                    <button type="button" className={btn} disabled={k === 0} onClick={() => setBlock(i, { images: move(b.images ?? [], k, k - 1) })}>←</button>
                    <button type="button" className={btn} disabled={k === (b.images?.length ?? 0) - 1} onClick={() => setBlock(i, { images: move(b.images ?? [], k, k + 1) })}>→</button>
                    <button type="button" className={`${btn} !bg-red-700`} onClick={() => setBlock(i, { images: (b.images ?? []).filter((_, j) => j !== k) })}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <MultiImageUpload label="Add photos" images={[]} onUploading={setUploading} onChange={(urls) => setBlock(i, { images: [...(b.images ?? []), ...urls.map((src) => ({ src }))] })} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field name="Link label (optional)" value={b.link?.label} onChange={(v) => setBlock(i, { link: v || b.link?.href ? { label: v, href: b.link?.href ?? '' } : undefined })} />
            <Field name="Link URL (optional)" value={b.link?.href} onChange={(v) => setBlock(i, { link: v || b.link?.label ? { label: b.link?.label ?? '', href: v } : undefined })} />
          </div>
        </section>
      ))}

      <button type="button" className={btn} onClick={() => setDoc({ ...doc, blocks: [...doc.blocks, { id: `section-${Date.now().toString(36)}`, title: 'New section', paragraphs: [''] }] })}>Add section</button>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-800 bg-black/95 p-4">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <button type="button" disabled={uploading || status.kind === 'saving'} onClick={() => save()} className="rounded-full bg-[#CC0000] px-6 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {status.kind === 'saving' ? 'Saving…' : uploading ? 'Uploading…' : 'Save'}
          </button>
          <button type="button" onClick={() => save(true)} className="text-xs text-zinc-500 underline">Reset to original</button>
          {status.message ? <p role="status" className={`text-sm ${status.kind === 'error' ? 'text-red-400' : 'text-emerald-400'}`}>{status.message}</p> : null}
        </div>
      </div>
    </div>
  )
}

function ListEditor({ title, items, onChange }: { title: string; items: DocItem[]; onChange: (items: DocItem[]) => void }) {
  const set = (k: number, patch: Partial<DocItem>) => onChange(items.map((x, j) => (j === k ? { ...x, ...patch } : x)))
  return (
    <div>
      <span className={label}>{title}</span>
      {items.map((it, k) => (
        <div key={k} className="mb-2 space-y-1 rounded-xl bg-zinc-950 p-2">
          <input className={input} placeholder="Title" value={it.label} onChange={(e) => set(k, { label: e.target.value })} />
          <input className={input} placeholder="Value / role" value={it.value ?? ''} onChange={(e) => set(k, { value: e.target.value || undefined })} />
          <textarea className={input} rows={2} placeholder="Description" value={it.sub ?? ''} onChange={(e) => set(k, { sub: e.target.value || undefined })} />
          <input className={input} placeholder="Badge" value={it.badge ?? ''} onChange={(e) => set(k, { badge: e.target.value || undefined })} />
          <div className="flex gap-1">
            <button type="button" className={btn} disabled={k === 0} onClick={() => onChange(move(items, k, k - 1))}>Up</button>
            <button type="button" className={btn} disabled={k === items.length - 1} onClick={() => onChange(move(items, k, k + 1))}>Down</button>
            <button type="button" className={`${btn} !bg-red-700`} onClick={() => onChange(items.filter((_, j) => j !== k))}>Remove</button>
          </div>
        </div>
      ))}
      <button type="button" className={btn} onClick={() => onChange([...items, { label: '' }])}>Add card</button>
    </div>
  )
}
