import type { SizedPng } from './ico'

/** ICNS types holding a PNG, with the side of that PNG. The ic11–ic14 ones are the Retina (@2x) versions. */
const TYPES: [string, number][] = [
  ['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024],
  ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512],
]

export const ICNS_SIZES = [16, 32, 64, 128, 256, 512, 1024]

/** A macOS .icns with PNG entries. Needs a PNG for each of ICNS_SIZES. */
export function writeIcns(images: SizedPng[]): Buffer {
  const bySize = new Map(images.map((i) => [i.size, i.png]))
  const entries = TYPES.map(([type, size]) => {
    const png = bySize.get(size)
    if (!png) throw new Error(`ICNS needs a ${size}px image`)
    const head = Buffer.alloc(8)
    head.write(type, 0, 'ascii')
    head.writeUInt32BE(png.length + 8, 4)
    return Buffer.concat([head, png])
  })
  const body = Buffer.concat(entries)
  const head = Buffer.alloc(8)
  head.write('icns', 0, 'ascii')
  head.writeUInt32BE(body.length + 8, 4)
  return Buffer.concat([head, body])
}

/** The entries of an .icns. Throws if the file is not a readable .icns. */
export function readIcns(buf: Buffer): { type: string; size: number }[] {
  if (buf.length < 8 || buf.toString('ascii', 0, 4) !== 'icns') throw new Error('not an ICNS file')
  if (buf.readUInt32BE(4) !== buf.length) throw new Error('ICNS file is truncated')
  const sizes = new Map(TYPES)
  const out: { type: string; size: number }[] = []
  let pos = 8
  while (pos < buf.length) {
    if (pos + 8 > buf.length) throw new Error('ICNS file is truncated')
    const type = buf.toString('ascii', pos, pos + 4)
    const length = buf.readUInt32BE(pos + 4)
    if (length < 8 || pos + length > buf.length) throw new Error('ICNS file is truncated')
    out.push({ type, size: sizes.get(type) ?? 0 })
    pos += length
  }
  return out
}
