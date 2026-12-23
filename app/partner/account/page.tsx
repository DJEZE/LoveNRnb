import { Card, NoAccess, PartnerShell, Table } from '@/components/partner/Shell'
import { partnerContext } from '@/lib/partners/context'

export const dynamic = 'force-dynamic'

export default async function PartnerAccount({ searchParams }: { searchParams: Promise<{ venue?: string }> }) {
  const sp = await searchParams
  const ctx = await partnerContext(sp.venue, '/partner/account')
  if ('denied' in ctx) return <NoAccess />
  return (
    <PartnerShell ctx={ctx} active="/partner/account" title="Account Settings">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="You">
          <Table head={['', '']} rows={[['Name', ctx.session.name ?? '—'], ['Email', ctx.session.email ?? '—'], ['Access', 'Read-only venue partner']]} />
          <p className="mt-4 font-body text-sm text-zinc-400">
            To change your password or email, open <a href="/account/profile" className="underline">your profile</a>. Forgot your password? Use &quot;Forgot password&quot; on the sign-in screen.
          </p>
        </Card>
        <Card title="Venue">
          <Table head={['', '']} rows={[['Venue', ctx.venue.name], ['City', `${ctx.venue.city}, ${ctx.venue.state}`], ['Capacity', ctx.venue.capacity ?? '—'], ['Age policy', ctx.venue.agePolicy ?? '—'], ['Venues on this login', ctx.venues.map((v) => v.name).join(', ')]]} />
          <p className="mt-4 font-body text-sm text-zinc-400">Need another person added, or a change to your agreement? Email tickets@lovenrnb.com.</p>
        </Card>
      </div>
    </PartnerShell>
  )
}
