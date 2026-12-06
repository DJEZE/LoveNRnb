import { NextRequest, NextResponse } from 'next/server'
import { ConfigError } from '@/lib/tickets/config'
import { loadPublicKeys, verifyTicketToken } from '@/lib/tickets/qr'
import { ticketQrPng } from '@/lib/tickets/qr-image'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token: rawToken } = await params
  const token = rawToken?.trim() ?? ''
  if (!token || token.length > 2000) {
    return new NextResponse(null, { status: 404 })
  }
  try {
    const verified = verifyTicketToken(token, loadPublicKeys())
    if (!verified.ok) return new NextResponse(null, { status: 404 })
    const png = await ticketQrPng(token)
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400',
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(JSON.stringify({
        level: 'error',
        msg: 'ticket_qr_unavailable',
        error: error.message,
      }))
      return new NextResponse(null, { status: 503 })
    }
    throw error
  }
}
