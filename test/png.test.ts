import { describe, expect, it } from 'vitest'
import { readPng } from '../src/png'
import { encodePng } from './pngutil'

const rgba = (alpha: number[]) => [
  [255, 0, 0, alpha[0]!, 0, 255, 0, alpha[1]!],
  [0, 0, 255, alpha[2]!, 9, 9, 9, alpha[3]!],
]

describe('readPng', () => {
  it('reads RGBA 8-bit size and opacity', () => {
    expect(readPng(encodePng({ width: 2, height: 2, colorType: 6, rows: rgba([255, 255, 255, 255]) })))
      .toMatchObject({ width: 2, height: 2, colorType: 6, bitDepth: 8, interlaced: false, opaque: true })
    expect(readPng(encodePng({ width: 2, height: 2, colorType: 6, rows: rgba([255, 255, 0, 255]) })).opaque).toBe(false)
  })

  it('undoes every row filter', () => {
    for (const filter of [1, 2, 3, 4]) {
      expect(readPng(encodePng({ width: 2, height: 2, colorType: 6, rows: rgba([255, 255, 255, 255]), filter })).opaque, `filter ${filter}`).toBe(true)
      expect(readPng(encodePng({ width: 2, height: 2, colorType: 6, rows: rgba([255, 255, 255, 3]), filter })).opaque, `filter ${filter}`).toBe(false)
    }
  })

  it('treats RGB and grey without tRNS as opaque, also at 16 bits', () => {
    expect(readPng(encodePng({ width: 1, height: 1, colorType: 2, rows: [[1, 2, 3]] })).opaque).toBe(true)
    expect(readPng(encodePng({ width: 2, height: 1, colorType: 0, bitDepth: 16, rows: [[0, 1, 2, 3]] })))
      .toMatchObject({ width: 2, height: 1, bitDepth: 16, opaque: true })
  })

  it('reads 16-bit alpha', () => {
    expect(readPng(encodePng({ width: 1, height: 1, colorType: 4, bitDepth: 16, rows: [[7, 7, 0xff, 0xff]] })).opaque).toBe(true)
    expect(readPng(encodePng({ width: 1, height: 1, colorType: 4, bitDepth: 16, rows: [[7, 7, 0x00, 0xff]] })).opaque).toBe(false)
  })

  it('looks at tRNS for palette images', () => {
    const base = { width: 1, height: 1, colorType: 3, rows: [[0]], palette: [1, 2, 3, 4, 5, 6] }
    expect(readPng(encodePng(base)).opaque).toBe(true)
    expect(readPng(encodePng({ ...base, trns: [255, 0] })).opaque).toBe(false)
    expect(readPng(encodePng({ ...base, trns: [255, 255] })).opaque).toBe(true)
  })

  it('cannot tell for interlaced images', () => {
    expect(readPng(encodePng({ width: 1, height: 1, colorType: 6, rows: [[1, 1, 1, 1]], interlaced: true })).opaque).toBeNull()
  })

  it('rejects anything that is not a PNG', () => {
    expect(() => readPng(Buffer.from('hello world, not a png'))).toThrow('not a PNG')
  })
})
