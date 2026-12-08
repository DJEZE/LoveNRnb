export type RasterKind = 'jpeg' | 'png' | 'webp' | 'gif'

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  let text = ''
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(bytes[offset + index] ?? 0)
  }
  return text
}

/** JPEG, PNG, WebP, or GIF from the leading bytes. Names and Content-Type are ignored. */
export function detectRasterImage(bytes: Uint8Array): RasterKind | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'png'
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'webp'
  if (bytes.length >= 6 && (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a')) return 'gif'
  return null
}

function declaredLength(res: Response): number | null {
  const range = res.headers.get('content-range')
  const total = range ? /\/(\d+)\s*$/.exec(range)?.[1] : undefined
  if (total) {
    const size = Number(total)
    return Number.isFinite(size) ? size : null
  }
  if (res.status === 206) return null
  const length = res.headers.get('content-length')
  if (!length || !/^\d+$/.test(length)) return null
  return Number(length)
}

/** Read the stored object and accept it only when the bytes are a raster image within the size cap. */
export async function storedRasterIsAllowed(url: string, maxBytes: number): Promise<boolean> {
  const res = await fetch(url, { headers: { Range: 'bytes=0-31' } })
  if (!res.ok && res.status !== 206) return false
  const size = declaredLength(res)
  if (size !== null && size > maxBytes) return false
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.byteLength > maxBytes) return false
  return detectRasterImage(bytes) !== null
}
