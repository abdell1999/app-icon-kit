import { describe, expect, it } from 'vitest'
import { readIcns, writeIcns } from '../src/icns'
import { readIco, writeIco } from '../src/ico'
import { readPng } from '../src/png'
import { renderPng } from '../src/render'

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><circle cx="2" cy="2" r="2" fill="#09f"/></svg>'
const images = (sizes: number[]) => sizes.map((size) => ({ size, png: renderPng(SVG, size) }))

describe('ICO', () => {
  const sizes = [16, 24, 32, 48, 64, 256]
  const ico = writeIco(images(sizes))

  it('writes a header and one PNG entry per size', () => {
    expect([...ico.subarray(0, 4)]).toEqual([0, 0, 1, 0])
    expect(ico.readUInt16LE(4)).toBe(6)
    expect(readIco(ico)).toEqual(sizes)
    for (let i = 0; i < sizes.length; i++) {
      const e = 6 + i * 16
      const data = ico.subarray(ico.readUInt32LE(e + 12), ico.readUInt32LE(e + 12) + ico.readUInt32LE(e + 8))
      expect(readPng(data).width).toBe(sizes[i])
    }
    expect(ico[6 + 5 * 16]).toBe(0) // 256 is stored as 0
  })
  it('rejects truncated files', () => {
    expect(() => readIco(ico.subarray(0, 20))).toThrow()
    expect(() => readIco(Buffer.from('nope'))).toThrow()
  })
})

describe('ICNS', () => {
  const icns = writeIcns(images([16, 32, 64, 128, 256, 512, 1024]))

  it('writes every standard and Retina type', () => {
    expect(icns.toString('ascii', 0, 4)).toBe('icns')
    expect(icns.readUInt32BE(4)).toBe(icns.length)
    expect(readIcns(icns)).toEqual([
      { type: 'icp4', size: 16 }, { type: 'icp5', size: 32 }, { type: 'icp6', size: 64 },
      { type: 'ic07', size: 128 }, { type: 'ic08', size: 256 }, { type: 'ic09', size: 512 }, { type: 'ic10', size: 1024 },
      { type: 'ic11', size: 32 }, { type: 'ic12', size: 64 }, { type: 'ic13', size: 256 }, { type: 'ic14', size: 512 },
    ])
  })
  it('needs every size and rejects truncated files', () => {
    expect(() => writeIcns(images([16, 32]))).toThrow(/64/)
    expect(() => readIcns(icns.subarray(0, 30))).toThrow()
  })
})
