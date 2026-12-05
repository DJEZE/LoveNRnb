import QRCode from 'qrcode'

/** Printed size of the inline QR. The PNG is twice this so phone screens stay sharp. */
export const TICKET_QR_DISPLAY_PX = 280
export const TICKET_QR_PIXELS = TICKET_QR_DISPLAY_PX * 2

export function ticketQrUrl(origin: string, token: string): string {
  return `${origin}/api/tickets/qr/${encodeURIComponent(token)}`
}

export async function ticketQrPng(token: string): Promise<Buffer> {
  return QRCode.toBuffer(token, {
    type: 'png',
    width: TICKET_QR_PIXELS,
    margin: 2,
    errorCorrectionLevel: 'M',
  })
}
