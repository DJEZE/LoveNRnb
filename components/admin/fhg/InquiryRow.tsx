'use client'

import { useState } from 'react'
import { ownerName } from '@/lib/fhg/brands'
import { updateInquiryAction } from '@/lib/fhg/admin-actions'
import { btn2, Choice, Note, Text, useSave } from './fields'

export type InquiryView = { id: string; status: string; name: string; email: string; company: string | null; job_title: string | null; phone: string | null; website: string | null; partnership_type: string | null; brand: string | null; budget: string | null; city: string | null; timeline: string | null; message: string; notes: string | null; when: string }

export function InquiryRow({ q, statuses }: { q: InquiryView; statuses: (readonly [string, string])[] }) {
  const [status, setStatus] = useState(q.status), [notes, setNotes] = useState(q.notes ?? '')
  const a = useSave()
  const facts = [['Type', q.partnership_type], ['Brand', q.brand ? ownerName(q.brand) : null], ['Budget', q.budget], ['City', q.city], ['Timeline', q.timeline], ['Phone', q.phone], ['Website', q.website]].filter(([, v]) => v)
  return (
    <li className="border-t border-zinc-800 py-5">
      <div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold">{q.company ? `${q.company}: ` : ''}{q.name}{q.job_title ? `, ${q.job_title}` : ''}</p><p className="text-sm text-zinc-400">{q.when}</p></div>
      <p className="mt-1 text-sm"><a className="underline" href={`mailto:${q.email}`}>{q.email}</a></p>
      {facts.length ? <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">{facts.map(([k, v]) => <div key={k} className="flex gap-1.5"><dt className="text-zinc-400">{k}:</dt><dd>{v}</dd></div>)}</dl> : null}
      <p className="mt-3 max-w-3xl whitespace-pre-line break-words text-sm text-zinc-200">{q.message}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[14rem_1fr_auto] sm:items-end"><Choice label="Status" value={status} onChange={setStatus} options={statuses} /><Text label="Private notes" value={notes} onChange={setNotes} /><button type="button" className={btn2} disabled={a.busy} onClick={() => a.run(() => updateInquiryAction(q.id, status, notes))}>Save</button></div>
      <div className="mt-2"><Note msg={a.msg} /></div>
    </li>
  )
}
