export interface SizedPng {
  size: number
  png: Buffer
}

/** A Windows .ico with every image stored as PNG (valid since Windows Vista and in every current browser). */
export function writeIco(images: SizedPng[]): Buffer {
  const header = Buffer.alloc(6 + images.length * 16)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach(({ size, png }, i) => {
    const e = 6 + i * 16
    header[e] = size >= 256 ? 0 : size
    header[e + 1] = size >= 256 ? 0 : size
    header.writeUInt16LE(1, e + 4) // colour planes
    header.writeUInt16LE(32, e + 6) // bits per pixel
    header.writeUInt32LE(png.length, e + 8)
    header.writeUInt32LE(offset, e + 12)
    offset += png.length
  })
  return Buffer.concat([header, ...images.map((i) => i.png)])
}

/** The sides of the images in an .ico, in order. Throws if the file is not a readable .ico. */
export function readIco(buf: Buffer): number[] {
  if (buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) throw new Error('not an ICO file')
  const count = buf.readUInt16LE(4)
  if (buf.length < 6 + count * 16) throw new Error('ICO file is truncated')
  const sizes: number[] = []
  for (let i = 0; i < count; i++) {
    const e = 6 + i * 16
    const length = buf.readUInt32LE(e + 8)
    const offset = buf.readUInt32LE(e + 12)
    if (offset + length > buf.length) throw new Error('ICO file is truncated')
    sizes.push(buf[e] === 0 ? 256 : buf[e]!)
  }
  return sizes
}
