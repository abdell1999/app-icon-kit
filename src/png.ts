import { deflateSync, inflateSync } from 'node:zlib'

export interface PngInfo {
  width: number
  height: number
  colorType: number
  bitDepth: number
  interlaced: boolean
  /** Whether every pixel is fully opaque; null when it cannot be told (interlaced images). */
  opaque: boolean | null
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

interface Parsed {
  info: Omit<PngInfo, 'opaque'>
  idat: Buffer
  trns?: Buffer
  palette?: Buffer
}

function parse(buf: Buffer): Parsed {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG')
  let pos = 8
  let info: Parsed['info'] | undefined
  const idat: Buffer[] = []
  let trns: Buffer | undefined
  let palette: Buffer | undefined
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString('ascii', pos + 4, pos + 8)
    const data = buf.subarray(pos + 8, pos + 8 + len)
    if (data.length !== len) throw new Error('not a PNG: truncated chunk')
    if (type === 'IHDR') {
      info = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), bitDepth: data[8]!, colorType: data[9]!, interlaced: data[12] === 1 }
    } else if (type === 'IDAT') idat.push(data)
    else if (type === 'tRNS') trns = data
    else if (type === 'PLTE') palette = data
    else if (type === 'IEND') break
    pos += 12 + len
  }
  if (!info || !(info.colorType in CHANNELS)) throw new Error('not a PNG: bad header')
  return { info, idat: Buffer.concat(idat), trns, palette }
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/** The unfiltered scanlines of a non-interlaced image, without filter bytes. */
function scanlines(p: Parsed): { rows: Buffer[]; bitsPerPixel: number } {
  const { width, height, bitDepth, colorType } = p.info
  const bitsPerPixel = CHANNELS[colorType]! * bitDepth
  const bpp = Math.max(1, bitsPerPixel >> 3)
  const stride = Math.ceil((width * bitsPerPixel) / 8)
  const data = inflateSync(p.idat)
  const rows: Buffer[] = []
  let prev = Buffer.alloc(stride)
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1)
    const filter = data[start]
    const row = Buffer.from(data.subarray(start + 1, start + 1 + stride))
    if (row.length !== stride || filter === undefined) throw new Error('not a PNG: truncated image data')
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp]! : 0
      const b = prev[i]!
      const c = i >= bpp ? prev[i - bpp]! : 0
      const pred = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth(a, b, c) : -1
      if (pred < 0) throw new Error(`not a PNG: unknown filter ${filter}`)
      row[i] = (row[i]! + pred) & 0xff
    }
    rows.push(row)
    prev = row
  }
  return { rows, bitsPerPixel }
}

/** The pixels as 8-bit RGBA, row after row. Interlaced images are not supported. */
export function decodePixels(buf: Buffer): { width: number; height: number; rgba: Buffer } {
  const p = parse(buf)
  const { width, height, bitDepth, colorType, interlaced } = p.info
  if (interlaced) throw new Error('interlaced PNG not supported')
  const { rows } = scanlines(p)
  const out = Buffer.alloc(width * height * 4)
  const sample = (row: Buffer, index: number): number => {
    if (bitDepth === 16) return row[index * 2]!
    if (bitDepth === 8) return row[index]!
    const perByte = 8 / bitDepth
    const byte = row[Math.floor(index / perByte)]!
    const shift = 8 - bitDepth * ((index % perByte) + 1)
    const v = (byte >> shift) & ((1 << bitDepth) - 1)
    return colorType === 3 ? v : Math.round((v * 255) / ((1 << bitDepth) - 1))
  }
  const ch = CHANNELS[colorType]!
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      let r: number, g: number, b: number, a = 255
      if (colorType === 3) {
        const i = sample(row, x)
        r = p.palette?.[i * 3] ?? 0; g = p.palette?.[i * 3 + 1] ?? 0; b = p.palette?.[i * 3 + 2] ?? 0
        a = p.trns?.[i] ?? 255
      } else if (colorType === 0 || colorType === 4) {
        r = g = b = sample(row, x * ch)
        if (colorType === 4) a = sample(row, x * ch + 1)
      } else {
        r = sample(row, x * ch); g = sample(row, x * ch + 1); b = sample(row, x * ch + 2)
        if (colorType === 6) a = sample(row, x * ch + 3)
      }
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a
    }
  })
  return { width, height, rgba: out }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  let c = 0xffffffff
  for (let i = 4; i < 8 + data.length; i++) c = CRC_TABLE[(c ^ out[i]!) & 0xff]! ^ (c >>> 8)
  out.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + data.length)
  return out
}

/**
 * The same pixels in a smaller file: resvg writes its PNGs fast, not small. No row filter, because on the flat
 * colours of an icon it gives the smallest files. Always 8-bit RGBA, the only format Tauri takes.
 * Returns `buf` itself when it is already smaller.
 */
export function packPng(buf: Buffer): Buffer {
  const { width, height, rgba } = decodePixels(buf)
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  const data = deflateSync(raw, { level: 9, memLevel: 9 })
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const out = Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', data), chunk('IEND', Buffer.alloc(0))])
  return out.length < buf.length ? out : buf
}

export function readPng(buf: Buffer): PngInfo {
  const p = parse(buf)
  const { colorType, interlaced } = p.info
  let opaque: boolean | null
  if (colorType === 0 || colorType === 2) opaque = !p.trns
  else if (colorType === 3) opaque = !p.trns || p.trns.every((a) => a === 255)
  else if (interlaced) opaque = null
  else {
    const { rgba } = decodePixels(buf)
    opaque = true
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) { opaque = false; break }
    // 16-bit alpha: the low byte also has to be full.
    if (opaque && p.info.bitDepth === 16) {
      const { rows } = scanlines(p)
      const ch = CHANNELS[colorType]!
      outer: for (const row of rows) for (let x = 0; x < p.info.width; x++) {
        const i = (x * ch + ch - 1) * 2
        if (row[i] !== 255 || row[i + 1] !== 255) { opaque = false; break outer }
      }
    }
  }
  return { ...p.info, opaque }
}
