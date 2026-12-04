import jsQR from 'jsqr'

/** Read one camera frame. Returns the QR text, or null when the frame has no code. */
export function decodeQrFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): string | null {
  if (width < 1 || height < 1 || data.length < width * height * 4) return null
  const code = jsQR(data, width, height, { inversionAttempts: 'dontInvert' })
  return code?.data ?? null
}
