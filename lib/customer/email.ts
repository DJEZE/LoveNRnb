const BREVO_API = 'https://api.brevo.com/v3/smtp/email'
const FROM_EMAIL = process.env.BREVO_TICKETS_SENDER_EMAIL ?? 'tickets@lovenrnb.com'
const FROM_NAME = 'LoveNRnB'

async function sendBrevo(to: string, subject: string, html: string, text: string) {
  const apiKey = process.env.BREVO_API_KEY
  if (!apiKey) {
    console.error('BREVO_API_KEY not set — skipping customer email')
    return
  }
  const res = await fetch(BREVO_API, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': apiKey },
    body: JSON.stringify({
      sender: { name: FROM_NAME, email: FROM_EMAIL },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  })
  if (!res.ok) {
    const body = await res.text()
    console.error(`Brevo customer email failed (${res.status}): ${body.slice(0, 200)}`)
  }
}

export async function sendVerifyEmail(to: string, name: string, verifyUrl: string) {
  const subject = 'Verify your LoveNRnB account'
  const html = `
<div style="font-family:sans-serif;max-width:480px;margin:0 auto;background:#000;color:#fff;padding:32px 24px">
  <p style="font-size:22px;font-weight:bold;margin:0 0 8px">Verify your email</p>
  <p style="color:#aaa;margin:0 0 24px">Hi ${escHtml(name)}, confirm your email address to access your LoveNRnB account.</p>
  <a href="${escHtml(verifyUrl)}" style="display:inline-block;background:#CC0000;color:#fff;padding:12px 28px;text-decoration:none;font-weight:bold;font-size:14px;letter-spacing:0.08em">Verify email</a>
  <p style="color:#555;font-size:12px;margin:24px 0 0">Link expires in 24 hours. If you didn't create an account, ignore this email.</p>
</div>`
  const text = `Verify your LoveNRnB account\n\nHi ${name},\n\nVerify your email: ${verifyUrl}\n\nExpires in 24 hours.`
  await sendBrevo(to, subject, html, text)
}

export async function sendPasswordResetEmail(to: string, name: string, resetUrl: string) {
  const subject = 'Reset your LoveNRnB password'
  const html = `
<div style="font-family:sans-serif;max-width:480px;margin:0 auto;background:#000;color:#fff;padding:32px 24px">
  <p style="font-size:22px;font-weight:bold;margin:0 0 8px">Reset your password</p>
  <p style="color:#aaa;margin:0 0 24px">Hi ${escHtml(name)}, click below to set a new password for your LoveNRnB account.</p>
  <a href="${escHtml(resetUrl)}" style="display:inline-block;background:#CC0000;color:#fff;padding:12px 28px;text-decoration:none;font-weight:bold;font-size:14px;letter-spacing:0.08em">Reset password</a>
  <p style="color:#555;font-size:12px;margin:24px 0 0">Link expires in 1 hour. If you didn't request this, ignore this email.</p>
</div>`
  const text = `Reset your LoveNRnB password\n\nHi ${name},\n\nReset your password: ${resetUrl}\n\nExpires in 1 hour.`
  await sendBrevo(to, subject, html, text)
}

function escHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
