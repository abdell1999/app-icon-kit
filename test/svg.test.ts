import { describe, expect, it } from 'vitest'
import { decodePixels, readPng } from '../src/png'
import { renderPng } from '../src/render'
import { compose, parseSvg } from '../src/svg'

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const RED_SHIFTED = `<svg ${NS} viewBox="-10 -10 120 120"><rect x="-10" y="-10" width="120" height="120" fill="#ff0000"/></svg>`

function pixel(png: Buffer, x: number, y: number): number[] {
  const { width, rgba } = decodePixels(png)
  const o = (y * width + x) * 4
  return [...rgba.subarray(o, o + 4)]
}

describe('parseSvg', () => {
  it('accepts square SVGs, also with a shifted viewBox or only width and height', () => {
    expect(parseSvg(`<svg ${NS} viewBox="0 0 64 64"/>`, 'source').hasText).toBe(false)
    expect(() => parseSvg(RED_SHIFTED, 'source')).not.toThrow()
    expect(() => parseSvg(`<svg ${NS} width="32" height="32"/>`, 'source')).not.toThrow()
    expect(() => parseSvg(`<svg ${NS} width="32px" height="32px"/>`, 'source')).not.toThrow()
  })
  it('rejects non-square SVGs naming the label', () => {
    expect(() => parseSvg(`<svg ${NS} viewBox="0 0 64 32"/>`, 'variants.small')).toThrow(/variants\.small.*square/)
    expect(() => parseSvg(`<svg ${NS} width="32" height="16"/>`, 'source')).toThrow(/source.*square/)
  })
  it('needs a viewBox or a size, and an svg root', () => {
    expect(() => parseSvg(`<svg ${NS}/>`, 'source')).toThrow(/source.*viewBox/)
    expect(() => parseSvg('<html></html>', 'source')).toThrow(/source.*not an SVG/)
  })
  it('rejects images linked by path, which would come out blank', () => {
    expect(() => parseSvg(`<svg ${NS} viewBox="0 0 8 8"><image href="logo.png" width="8" height="8"/></svg>`, 'source')).toThrow(/source.*logo\.png/)
    expect(() => parseSvg(`<svg ${NS} viewBox="0 0 8 8"><image xlink:href="data:image/png;base64,AA"/></svg>`, 'source')).not.toThrow()
  })
  it('notices text', () => {
    expect(parseSvg(`<svg ${NS} viewBox="0 0 8 8"><text>A</text></svg>`, 'source').hasText).toBe(true)
  })
})

describe('compose', () => {
  const src = parseSvg(RED_SHIFTED, 'source')

  it('draws a shifted viewBox whole', () => {
    expect(readPng(renderPng(compose(src, {}, 100), 100)).opaque).toBe(true)
  })
  it('shrinks onto a background', () => {
    const png = renderPng(compose(src, { scale: 0.8, background: '#000000' }, 100), 100)
    expect(readPng(png).opaque).toBe(true)
    expect(pixel(png, 5, 5)).toEqual([0, 0, 0, 255])
    expect(pixel(png, 50, 50)).toEqual([255, 0, 0, 255])
  })
  it('crops to a circle', () => {
    const png = renderPng(compose(src, { circle: true }, 100), 100)
    expect(readPng(png).opaque).toBe(false)
    expect(pixel(png, 0, 0)[3]).toBe(0)
    expect(pixel(png, 50, 50)[3]).toBe(255)
  })
  it('turns the drawing into a white silhouette', () => {
    expect(pixel(renderPng(compose(src, { monochrome: true }, 100), 100), 50, 50)).toEqual([255, 255, 255, 255])
  })

  it('draws images embedded in the source', () => {
    const inner = Buffer.from(`<svg ${NS} viewBox="0 0 10 10"><rect width="10" height="10" fill="#00ff00"/></svg>`).toString('base64')
    const nested = parseSvg(`<svg ${NS} viewBox="0 0 10 10"><image width="10" height="10" href="data:image/svg+xml;base64,${inner}"/></svg>`, 'source')
    expect(pixel(renderPng(compose(nested, {}, 64), 64), 32, 32)).toEqual([0, 255, 0, 255])
  })

  it('draws text with the system fonts', () => {
    const text = parseSvg(`<svg ${NS} viewBox="0 0 100 100"><text x="10" y="90" font-size="90" font-family="sans-serif" fill="#000">M</text></svg>`, 'source')
    const { rgba } = decodePixels(renderPng(compose(text, {}, 100), 100))
    expect(rgba.some((v, i) => i % 4 === 3 && v > 0)).toBe(true)
  })
})
