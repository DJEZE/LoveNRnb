import './env'
import assert from 'node:assert/strict'
import test from 'node:test'
import QRCode from 'qrcode'
import { decodeQrFromPixels } from '../../lib/scan/decode-qr'
import { scanReasonLabel } from '../../lib/scan/reasons'
import { loadSigningKeys, signTicketToken } from '../../lib/tickets/qr'

function paintQr(token: string): { pixels: Uint8ClampedArray; width: number; height: number } {
  const symbol = QRCode.create(token, { errorCorrectionLevel: 'M' })
  const modules = symbol.modules.size
  const quiet = 4
  const scale = 6
  const width = (modules + quiet * 2) * scale
  const height = width
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const col = Math.floor(x / scale) - quiet
      const row = Math.floor(y / scale) - quiet
      const dark = col >= 0 && row >= 0 && col < modules && row < modules && symbol.modules.get(row, col) === 1
      const index = (y * width + x) * 4
      const value = dark ? 0 : 255
      pixels[index] = value
      pixels[index + 1] = value
      pixels[index + 2] = value
      pixels[index + 3] = 255
    }
  }
  return { pixels, width, height }
}

test('the camera decoder reads a QR of a signed ticket token', () => {
  const keys = loadSigningKeys()
  const token = signTicketToken({
    tid: 'ticket_scan_decode',
    eid: 'event_scan_decode',
    v: 1,
    kid: keys.kid,
  }, keys)
  const image = paintQr(token)
  assert.equal(decodeQrFromPixels(image.pixels, image.width, image.height), token)
  assert.equal(decodeQrFromPixels(new Uint8ClampedArray(16), 2, 2), null)
})

test('scan reasons use the words the door sees', () => {
  assert.equal(scanReasonLabel('unauthorized'), 'Please sign in again')
  assert.equal(scanReasonLabel('checked_in', 200), 'Already checked in')
  assert.equal(scanReasonLabel('whatever', 401), 'Please sign in again')
  assert.equal(scanReasonLabel('scan_closed'), 'Scanning closed')
})
