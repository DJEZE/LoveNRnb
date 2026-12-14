import { NextRequest, NextResponse } from 'next/server'
import { getPrisma } from '@/lib/tickets/db'
import { verifyTicketToken, loadPublicKeys } from '@/lib/tickets/qr'
import { generateApplePass } from '@/lib/tickets/apple-pass'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token: rawToken } = await params
  const token = decodeURIComponent(rawToken)

  // Verify the ticket token signature
  let publicKeys: ReturnType<typeof loadPublicKeys>
  try {
    publicKeys = loadPublicKeys()
  } catch {
    return NextResponse.json({ error: 'Signing keys not configured' }, { status: 503 })
  }

  const result = verifyTicketToken(token, publicKeys)
  if (!result.ok) {
    return NextResponse.json({ error: 'Invalid ticket token' }, { status: 400 })
  }

  const prisma = getPrisma()
  const ticket = await prisma.ticket.findUnique({
    where: { id: result.payload.tid },
    include: {
      event: { include: { venue: true } },
      order: { select: { publicNumber: true, email: true } },
      ticketType: { select: { name: true } },
    },
  })

  if (!ticket) {
    return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  }

  // Block non-valid tickets
  if (ticket.status !== 'issued') {
    return NextResponse.json({ error: 'Ticket is not valid' }, { status: 403 })
  }

  const order = {
    publicNumber: ticket.order.publicNumber,
    email: ticket.order.email,
    event: ticket.event,
    tickets: [ticket],
  }

  const pkpass = await generateApplePass(ticket, order, token)
  if (!pkpass) {
    return NextResponse.json({ error: 'Apple Wallet not configured' }, { status: 503 })
  }

  return new NextResponse(new Uint8Array(pkpass), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.apple.pkpass',
      'Content-Disposition': `attachment; filename="lovenrnb-ticket.pkpass"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
