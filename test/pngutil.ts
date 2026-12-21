import { deflateSync } from 'node:zlib'

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/**
 * Encodes a test PNG. `rows` holds the raw bytes of each row (no filter byte), already packed for the
 * bit depth. Every row is written with `filter` (0–4), applied for real so the decoder has to undo it.
 */
export function encodePng(opts: {
  width: number
  height: number
  colorType: number
  bitDepth?: number
  rows: number[][]
  filter?: number
  palette?: number[]
  trns?: number[]
  interlaced?: boolean
}): Buffer {
  const bitDepth = opts.bitDepth ?? 8
  const filter = opts.filter ?? 0
  const bpp = Math.max(1, (CHANNELS[opts.colorType]! * bitDepth) / 8)
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(opts.width, 0)
  ihdr.writeUInt32BE(opts.height, 4)
  ihdr[8] = bitDepth
  ihdr[9] = opts.colorType
  ihdr[12] = opts.interlaced ? 1 : 0
  const raw: number[] = []
  let prev: number[] = []
  for (const row of opts.rows) {
    raw.push(filter)
    row.forEach((x, i) => {
      const a = i >= bpp ? row[i - bpp]! : 0
      const b = prev[i] ?? 0
      const c = i >= bpp ? (prev[i - bpp] ?? 0) : 0
      const pred = [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][filter]!
      raw.push((x - pred + 256) & 0xff)
    })
    prev = row
  }
  const parts = [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr)]
  if (opts.palette) parts.push(chunk('PLTE', Buffer.from(opts.palette)))
  if (opts.trns) parts.push(chunk('tRNS', Buffer.from(opts.trns)))
  parts.push(chunk('IDAT', deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0)))
  return Buffer.concat(parts)
}
