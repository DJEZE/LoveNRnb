import { NextRequest, NextResponse } from 'next/server'
import { rateLimited } from '@/lib/security/limit'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function cell(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return escapeHtml(String(value)).slice(0, 2000)
  }
  return '—'
}

// POST /api/inquiry
// Handles sponsorship and investor inquiry form submissions.
//
// To receive email notifications, add these env vars in Vercel:
//   BREVO_API_KEY        — your existing Brevo key
//   BREVO_NOTIFY_EMAIL   — the address that receives submissions (e.g. partnerships@lovenrnb.com)
//   BREVO_SENDER_EMAIL   — a verified sender in your Brevo account (same domain, e.g. noreply@lovenrnb.com)
//
// Without those vars the submission is still logged to Vercel's function logs.

export async function POST(req: NextRequest) {
  const limited = await rateLimited(req, 'POST /api/inquiry', 8, 60 * 60 * 1000)
  if (limited) return limited

  const body = await req.json().catch(() => null) as {
    type?: unknown
    email?: unknown
    name?: unknown
    [key: string]: unknown
  } | null
  if (!body || typeof body.email !== 'string' || typeof body.name !== 'string' || typeof body.type !== 'string') {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }
  const { type, email, name, ...fields } = body
  if (!type || !email || !name || email.length > 200 || name.length > 200) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const label = type === 'investor' ? 'Investor Inquiry' : 'Sponsorship Inquiry'
  const safeName = name.replace(/[\r\n]/g, ' ').slice(0, 200)
  console.log(`[${label}] from ${safeName} <${email}>`)

  const apiKey = process.env.BREVO_API_KEY
  const notifyEmail = process.env.BREVO_NOTIFY_EMAIL
  const senderEmail = process.env.BREVO_SENDER_EMAIL

  if (apiKey && notifyEmail && senderEmail) {
    const rows = Object.entries({ name, email, ...fields }).slice(0, 20)
      .map(([k, v]) => `<tr><td style="padding:6px 12px;color:#999;font-size:13px;white-space:nowrap">${escapeHtml(k).slice(0, 80)}</td><td style="padding:6px 12px;color:#fff;font-size:13px">${cell(v)}</td></tr>`)
      .join('')

    const htmlContent = `
      <div style="background:#000;padding:32px;font-family:sans-serif">
        <p style="color:#CC0000;font-size:11px;letter-spacing:0.3em;text-transform:uppercase;margin:0 0 8px">LoveNRnB Fest</p>
        <h2 style="color:#fff;margin:0 0 24px;font-size:22px">${label}</h2>
        <table style="border-collapse:collapse;width:100%;max-width:560px">
          ${rows}
        </table>
      </div>`

    await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { name: 'LoveNRnB Website', email: senderEmail },
        to: [{ email: notifyEmail }],
        subject: `${label} — ${safeName}`,
        htmlContent,
      }),
    }).catch((err) => console.error('Brevo send error:', err))
  }

  return NextResponse.json({ success: true })
}
