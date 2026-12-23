import { describe, expect, it } from 'vitest'
import { decodePixels, packPng, readPng } from '../src/png'
import { renderPng } from '../src/render'
import { draw, parseSvg } from '../src/svg'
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

describe('packPng', () => {
  const gradient = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
    + '<stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#3b82f6"/></linearGradient></defs>'
    + '<rect width="512" height="512" rx="112" fill="url(#g)"/><circle cx="256" cy="200" r="90" fill="#fff" fill-opacity="0.4"/></svg>'

  it('makes the file smaller without changing a pixel, still as 8-bit RGBA', () => {
    for (const size of [16, 48, 256]) {
      const raw = renderPng(gradient, size)
      const packed = packPng(raw)
      expect(packed.length, `${size}px`).toBeLessThan(raw.length)
      expect(decodePixels(packed).rgba.equals(decodePixels(raw).rgba), `${size}px`).toBe(true)
      // Tauri only takes RGBA icons, so opaque ones must not become RGB.
      expect(readPng(packed)).toMatchObject({ width: size, height: size, colorType: 6, bitDepth: 8 })
    }
  })

  it('keeps the colour of pixels with any alpha', () => {
    const png = encodePng({ width: 2, height: 2, colorType: 6, rows: rgba([0, 1, 128, 255]) })
    expect(decodePixels(packPng(png)).rgba.equals(decodePixels(png).rgba)).toBe(true)
  })

  it('never returns a bigger file', () => {
    const once = packPng(renderPng(gradient, 64))
    expect(packPng(once).length).toBeLessThanOrEqual(once.length)
  })

  it('is applied to the drawn icons', () => {
    expect(draw(parseSvg(gradient, 'source'), {}, 128).length).toBeLessThan(renderPng(gradient, 128).length)
  })
})
