import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdminPage } from '@/lib/admin/page-guard'
import {
  addDjezePresetAction, addExternalAction, createSettlementAction, inviteUserAction, resetLoginAction, saveAgreementAction,
  saveEventTermsAction, saveProfileAction, setUserActiveAction, updateExternalAction, updateSettlementAction,
} from '@/lib/partners/admin-actions'
import { fmtDate } from '@/lib/partners/data'
import { loadEventSummaries, loadVenueEvents, loadVenueFinance, venueProfile } from '@/lib/partners/metrics'
import { EXTERNAL_KIND_LABEL, EXTERNAL_KINDS, formatUsd, SETTLEMENT_STATUS_LABEL, SETTLEMENT_STATUSES, type AgreementTerms } from '@/lib/partners/revenue'
import { loadAccessLog, loadAgreements, loadPartnerUsers, loadProfiles, loadSettlementAudit, loadSettlements } from '@/lib/partners/store'

export const dynamic = 'force-dynamic'

const input = 'rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white'
const btn = 'rounded-lg bg-white px-3 py-2 text-sm font-semibold text-black'
const ghost = 'rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">{title}</h2>
      {children}
    </section>
  )
}

function termsSummary(t: AgreementTerms) {
  const parts = [`Online ${t.onlineVenueBps / 100}% venue`, `Door ${t.doorVenueBps / 100}% venue`]
  if (t.barMethod !== 'none') parts.push(`Bar ${t.barMethod}: ${t.barTiers.map((x) => `${t.barMethod === 'flat' ? '' : 'above '}${formatUsd(x.thresholdCents)} → ${x.bps / 100}%`).join(', ')}`)
  if (t.rentalFeeCents) parts.push(`Rental ${formatUsd(t.rentalFeeCents)}`)
  if (t.guaranteeCents) parts.push(`Guarantee ${formatUsd(t.guaranteeCents)}`)
  for (const e of t.venueExpenses) parts.push(`${e.label} ${formatUsd(e.cents)} covered by venue${e.paidBy === 'organizer' ? ' (reimbursed)' : ' (paid direct)'}`)
  parts.push(`Card fees: ${t.processingFees}`)
  return parts.join(' · ')
}

function AgreementForm({ venueId, familyId, name, t }: { venueId: string; familyId?: string; name?: string; t?: AgreementTerms }) {
  return (
    <form action={saveAgreementAction} className="grid gap-2 sm:grid-cols-2">
      <input type="hidden" name="venueId" value={venueId} />
      {familyId && <input type="hidden" name="familyId" value={familyId} />}
      <label className="text-xs text-zinc-400">Name<input name="name" required defaultValue={name} className={`${input} mt-1 w-full`} /></label>
      <label className="text-xs text-zinc-400">Card processing fees
        <select name="processingFees" defaultValue={t?.processingFees ?? 'shared'} className={`${input} mt-1 w-full`}>
          <option value="shared">Shared — taken off before the split</option><option value="organizer">Organizer pays</option><option value="venue">Venue pays</option>
        </select>
      </label>
      <label className="text-xs text-zinc-400">Online tickets — venue %<input name="onlinePct" defaultValue={t ? t.onlineVenueBps / 100 : ''} className={`${input} mt-1 w-full`} /></label>
      <label className="text-xs text-zinc-400">Door admission — venue %<input name="doorPct" defaultValue={t ? t.doorVenueBps / 100 : ''} className={`${input} mt-1 w-full`} /></label>
      <label className="text-xs text-zinc-400">Bar commission method
        <select name="barMethod" defaultValue={t?.barMethod ?? 'none'} className={`${input} mt-1 w-full`}>
          <option value="none">None</option><option value="flat">Flat — highest tier reached applies to all bar sales</option><option value="progressive">Progressive — each rate applies above its threshold</option>
        </select>
      </label>
      <label className="text-xs text-zinc-400">Bar tiers (one per line: sales $ = commission %)
        <textarea name="barTiers" rows={3} defaultValue={t?.barTiers.map((x) => `${x.thresholdCents / 100} = ${x.bps / 100}`).join('\n')} placeholder={'5000 = 5\n10000 = 10\n15000 = 15'} className={`${input} mt-1 w-full`} />
      </label>
      <label className="text-xs text-zinc-400">Venue rental fee $<input name="rental" defaultValue={t?.rentalFeeCents ? t.rentalFeeCents / 100 : ''} className={`${input} mt-1 w-full`} /></label>
      <label className="text-xs text-zinc-400">Venue guarantee $ (minimum ticket share)<input name="guarantee" defaultValue={t?.guaranteeCents ? t.guaranteeCents / 100 : ''} className={`${input} mt-1 w-full`} /></label>
      <label className="text-xs text-zinc-400 sm:col-span-2">Venue-covered expenses (one per line: label = $ = organizer|venue — who paid it up front)
        <textarea name="expenses" rows={2} defaultValue={t?.venueExpenses.map((e) => `${e.label} = ${e.cents / 100} = ${e.paidBy}`).join('\n')} placeholder="DJ budget = 500 = organizer" className={`${input} mt-1 w-full`} />
      </label>
      <label className="text-xs text-zinc-400 sm:col-span-2">Notes<input name="notes" defaultValue={t?.notes} className={`${input} mt-1 w-full`} /></label>
      <div className="sm:col-span-2"><button className={btn}>{familyId ? 'Save as new version' : 'Create agreement'}</button></div>
    </form>
  )
}

export default async function VenuePartnerAdmin({ params }: { params: Promise<{ venueId: string }> }) {
  await requireAdminPage()
  const { venueId } = await params
  const venue = await venueProfile(venueId)
  if (!venue) notFound()
  const [[profile], users, agreements, history, events, settlements, log] = await Promise.all([
    loadProfiles([venueId]), loadPartnerUsers(venueId), loadAgreements(venueId), loadAgreements(venueId, true),
    loadVenueEvents(venueId), loadSettlements([venueId]), loadAccessLog(venueId, 100),
  ])
  const summaries = await loadEventSummaries(events, venue.capacity)
  const finance = await loadVenueFinance(venueId, events, summaries)
  const audit = await loadSettlementAudit(settlements.map((s) => s.id))
  const eventName = new Map(events.map((e) => [e.id, e.name]))

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 text-white">
      <Link href="/admin/venue-partners" className="text-xs text-zinc-400">← Venue partners</Link>
      <h1 className="mb-1 mt-2 text-2xl font-bold">{venue.name}</h1>
      <p className="mb-6 text-sm text-zinc-400">{venue.city}, {venue.state} · {events.length} events · partners sign in at <span className="text-white">/partner</span></p>

      <Section title="Venue profile">
        <form action={saveProfileAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="venueId" value={venueId} />
          <label className="text-xs text-zinc-400">Display name<input name="displayName" defaultValue={profile?.displayName ?? venue.name} className={`${input} mt-1 block`} /></label>
          <label className="text-xs text-zinc-400">Logo URL<input name="logoUrl" defaultValue={profile?.logoUrl ?? ''} className={`${input} mt-1 block w-64`} /></label>
          <label className="text-xs text-zinc-400">Capacity<input name="capacity" defaultValue={profile?.capacity ?? ''} className={`${input} mt-1 block w-24`} /></label>
          <label className="text-xs text-zinc-400">Age policy<input name="agePolicy" defaultValue={profile?.agePolicy ?? ''} className={`${input} mt-1 block w-32`} /></label>
          <label className="flex items-center gap-2 text-xs text-zinc-300"><input type="checkbox" name="active" defaultChecked={profile?.active ?? true} /> Partnership on</label>
          <button className={btn}>Save</button>
        </form>
        <p className="mt-2 text-xs text-zinc-500">Event capacity and age rules stay on each event; these are the venue defaults shown on the dashboard.</p>
      </Section>

      <Section title="People with access">
        <table className="mb-3 w-full text-sm">
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-zinc-800">
                <td className="py-2">{u.name ?? '—'}</td>
                <td className="py-2">{u.email}</td>
                <td className="py-2 text-xs text-zinc-400">{u.clerkUserId ? 'Signed in' : 'Invited — not signed in yet'}</td>
                <td className="py-2 text-xs">{u.active ? <span className="text-emerald-400">Active</span> : <span className="text-red-400">Deactivated</span>}</td>
                <td className="py-2 text-right">
                  <form action={setUserActiveAction} className="inline">
                    <input type="hidden" name="venueId" value={venueId} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="active" value={u.active ? '0' : '1'} />
                    <button className={ghost}>{u.active ? 'Deactivate' : 'Reactivate'}</button>
                  </form>{' '}
                  {u.clerkUserId && (
                    <form action={resetLoginAction} className="inline">
                      <input type="hidden" name="venueId" value={venueId} /><input type="hidden" name="userId" value={u.id} />
                      <button className={ghost}>Reset login</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={inviteUserAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="venueId" value={venueId} />
          <input name="name" placeholder="Name" className={input} />
          <input name="email" type="email" required placeholder="Email" className={input} />
          <button className={btn}>Invite</button>
        </form>
        <p className="mt-2 text-xs text-zinc-500">Sends a sign-up email. They must sign in with this exact email (verified). The same person can be added to more than one venue.</p>
      </Section>

      <Section title="Revenue-sharing agreements">
        {agreements.map((a) => (
          <details key={a.id} className="mb-3 rounded-lg border border-zinc-800 p-3">
            <summary className="cursor-pointer text-sm"><strong>{a.name}</strong> <span className="text-zinc-500">v{a.version}</span><br /><span className="text-xs text-zinc-400">{termsSummary(a.terms)}</span></summary>
            <div className="mt-3"><AgreementForm venueId={venueId} familyId={a.familyId} name={a.name} t={a.terms} /></div>
            <p className="mt-2 text-xs text-zinc-500">Saving makes a new version for events from now on. Settlements already created keep the version they used.</p>
          </details>
        ))}
        <details className="rounded-lg border border-dashed border-zinc-700 p-3">
          <summary className="cursor-pointer text-sm">New agreement</summary>
          <div className="mt-3"><AgreementForm venueId={venueId} /></div>
        </details>
        {!agreements.some((a) => a.name === 'DJEZE & FRIENDS') && (
          <form action={addDjezePresetAction} className="mt-3">
            <input type="hidden" name="venueId" value={venueId} />
            <button className={ghost}>Add DJEZE &amp; FRIENDS agreement (50/50 tickets &amp; door, bar 5/10/15% at $5k/$10k/$15k flat, $500 DJ budget covered by venue)</button>
          </form>
        )}
        {history.some((a) => a.supersededAt) && (
          <details className="mt-3 text-xs text-zinc-500">
            <summary className="cursor-pointer">Older versions</summary>
            <ul className="mt-2 space-y-1">{history.filter((a) => a.supersededAt).map((a) => <li key={a.id}>{a.name} v{a.version} — retired {a.supersededAt?.toISOString().slice(0, 10)} — {termsSummary(a.terms)}</li>)}</ul>
          </details>
        )}
      </Section>

      <Section title="Events, outside revenue and settlements">
        <p className="mb-3 text-xs text-zinc-500">Agreements are never applied automatically: pick one per event. Outside revenue is only money that did NOT go through ticketing (Tap to Pay door sales are already counted).</p>
        <div className="space-y-3">
          {events.map((e) => {
            const x = summaries.get(e.id)!
            const f = finance.get(e.id)
            return (
              <details key={e.id} className="rounded-lg border border-zinc-800 p-3">
                <summary className="cursor-pointer text-sm">
                  <strong>{e.name}</strong> <span className="text-zinc-500">· {fmtDate(e.startsAt, e.timeZone)} · {x.ticketsSold} tickets · {formatUsd(x.netCents)} net</span>
                  {e.series && <span className="ml-2 rounded bg-zinc-800 px-1.5 text-xs">{e.series}</span>}
                  {f?.agreement ? <span className="ml-2 text-xs text-emerald-400">{f.agreement.name}</span> : <span className="ml-2 text-xs text-amber-400">no agreement</span>}
                </summary>
                <div className="mt-3 grid gap-4 lg:grid-cols-2">
                  <form action={saveEventTermsAction} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="venueId" value={venueId} /><input type="hidden" name="eventId" value={e.id} />
                    <label className="text-xs text-zinc-400">Agreement
                      <select name="agreementFamily" defaultValue={e.agreementFamily ?? ''} className={`${input} mt-1 block`}>
                        <option value="">None</option>
                        {agreements.map((a) => <option key={a.familyId} value={a.familyId}>{a.name} (v{a.version})</option>)}
                      </select>
                    </label>
                    <label className="text-xs text-zinc-400">Series<input name="series" defaultValue={e.series ?? ''} placeholder="e.g. DJEZE & FRIENDS" className={`${input} mt-1 block`} /></label>
                    <button className={btn}>Save</button>
                  </form>
                  <form action={addExternalAction} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="venueId" value={venueId} /><input type="hidden" name="eventId" value={e.id} />
                    <select name="kind" className={input}>{EXTERNAL_KINDS.map((k) => <option key={k} value={k}>{EXTERNAL_KIND_LABEL[k]}</option>)}</select>
                    <input name="amount" placeholder="$ (adjustments: + to venue, − from venue)" className={`${input} w-56`} />
                    <select name="collectedBy" className={input}><option value="venue">Venue holds it</option><option value="organizer">We hold it</option></select>
                    <input name="label" placeholder="Note" className={`${input} w-32`} />
                    <button className={btn}>Add</button>
                  </form>
                </div>
                {f && f.external.length > 0 && (
                  <table className="mt-3 w-full text-xs">
                    <tbody>
                      {f.external.map((r) => (
                        <tr key={r.id} className="border-b border-zinc-800">
                          <td className="py-1.5">{EXTERNAL_KIND_LABEL[r.kind]}</td><td>{formatUsd(r.amountCents)}</td><td>{r.collectedBy === 'venue' ? 'Venue holds' : 'We hold'}</td><td>{r.label}</td>
                          <td className={r.status === 'reconciled' ? 'text-emerald-400' : 'text-amber-400'}>{r.status}</td>
                          <td className="text-right">
                            {(['reconcile', 'unreconcile', 'void'] as const).filter((op) => op !== (r.status === 'reconciled' ? 'reconcile' : 'unreconcile')).map((op) => (
                              <form key={op} action={updateExternalAction} className="inline">
                                <input type="hidden" name="venueId" value={venueId} /><input type="hidden" name="eventId" value={e.id} /><input type="hidden" name="entryId" value={r.id} /><input type="hidden" name="op" value={op} />
                                <button className={`${ghost} ml-1`}>{op === 'void' ? 'Remove' : op === 'reconcile' ? 'Mark reconciled' : 'Mark reported'}</button>
                              </form>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {f?.estimate && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                    <span>Distributable {formatUsd(f.estimate.totalDistributableCents)}</span>
                    <span>Venue share {formatUsd(f.estimate.venueTicketShareCents)}</span>
                    <span>Bar commission {formatUsd(f.estimate.barCommissionCents)}</span>
                    <strong>{f.estimate.payingParty === 'organizer' ? 'We pay venue' : f.estimate.payingParty === 'venue' ? 'Venue pays us' : 'Even'} {formatUsd(f.estimate.totalCents)}</strong>
                    <form action={createSettlementAction} className="inline">
                      <input type="hidden" name="venueId" value={venueId} /><input type="hidden" name="eventId" value={e.id} />
                      <button className={ghost}>Create settlement from these numbers</button>
                    </form>
                  </div>
                )}
              </details>
            )
          })}
          {events.length === 0 && <p className="text-sm text-zinc-500">No events at this venue yet.</p>}
        </div>
      </Section>

      <Section title="Settlements">
        <p className="mb-3 text-xs text-zinc-500">Recording a payment here never moves money. Pay through your bank or Stripe yourself, then record it.</p>
        <div className="space-y-3">
          {settlements.map((s) => (
            <div key={s.id} className="rounded-lg border border-zinc-800 p-3 text-sm">
              <p><strong>{eventName.get(s.eventId) ?? 'Event'}</strong> — {formatUsd(s.totalCents)} · {s.payingParty} → {s.receivingParty} · {SETTLEMENT_STATUS_LABEL[s.status]} · {s.snapshot.agreementName} v{s.snapshot.agreementVersion}</p>
              <form action={updateSettlementAction} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="venueId" value={venueId} /><input type="hidden" name="settlementId" value={s.id} />
                <select name="status" defaultValue={s.status} className={input}>{SETTLEMENT_STATUSES.map((st) => <option key={st} value={st}>{SETTLEMENT_STATUS_LABEL[st]}</option>)}</select>
                <input name="paid" defaultValue={(s.paidCents / 100).toFixed(2)} placeholder="Paid $" className={`${input} w-28`} />
                <input type="date" name="settlementDate" defaultValue={s.settlementDate?.toISOString().slice(0, 10) ?? ''} className={input} />
                <input name="reference" defaultValue={s.paymentReference ?? ''} placeholder="Payment reference" className={input} />
                <button className={btn}>Update</button>
              </form>
              <details className="mt-2 text-xs text-zinc-500">
                <summary className="cursor-pointer">History</summary>
                <ul className="mt-1 space-y-0.5">{audit.filter((a) => a.settlement_id === s.id).map((a, i) => <li key={i}>{a.created_at.toISOString().replace('T', ' ').slice(0, 16)} · {a.actor} · {a.action} · {JSON.stringify(a.detail)}</li>)}</ul>
              </details>
            </div>
          ))}
          {settlements.length === 0 && <p className="text-sm text-zinc-500">No settlements yet.</p>}
        </div>
      </Section>

      <Section title="Access log">
        <ul className="max-h-64 space-y-0.5 overflow-auto text-xs text-zinc-400">
          {log.map((l, i) => <li key={i}>{l.created_at.toISOString().replace('T', ' ').slice(0, 16)} · {l.email ?? l.user_id} · {l.path}</li>)}
          {log.length === 0 && <li>No visits yet.</li>}
        </ul>
      </Section>
    </div>
  )
}
