/** Small helpers shared by the public form routes. */
export function clean(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  return v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max) || null
}
export const validEmail = (v: string | null): v is string => !!v && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v)
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Emails the team through the same Brevo notification settings the other forms use. Never throws. True = sent. */
export async function notifyTeam(subject: string, fields: Record<string, string | null>, footer: string): Promise<boolean> {
  const { BREVO_API_KEY: key, BREVO_NOTIFY_EMAIL: to, BREVO_SENDER_EMAIL: from } = process.env
  if (!key || !to || !from) return false
  const rows = Object.entries(fields).filter(([, v]) => v).map(([k, v]) => `<tr><td style="padding:4px 10px;color:#777;vertical-align:top">${esc(k)}</td><td style="padding:4px 10px">${esc(v!).replace(/\n/g, '<br>')}</td></tr>`).join('')
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': key },
    body: JSON.stringify({ sender: { name: 'Fifty Hospitality Group', email: from }, to: [{ email: to }], ...(fields.Email ? { replyTo: { email: fields.Email } } : {}), subject: subject.replace(/[\r\n]/g, ' ').slice(0, 180), htmlContent: `<table>${rows}</table><p>${esc(footer)}</p>` }),
  }).catch(() => null)
  return res?.ok === true
}
