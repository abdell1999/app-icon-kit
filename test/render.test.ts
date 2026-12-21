import { describe, expect, it } from 'vitest'
import { readPng } from '../src/png'
import { renderPng } from '../src/render'

const NS = 'xmlns="http://www.w3.org/2000/svg"'

describe('renderPng', () => {
  it('draws the SVG at the size asked', () => {
    const png = renderPng(`<svg ${NS} viewBox="0 0 10 10"><rect width="10" height="10" fill="#f00"/></svg>`, 48)
    expect(readPng(png)).toMatchObject({ width: 48, height: 48, opaque: true })
  })
  it('keeps transparency', () => {
    const png = renderPng(`<svg ${NS} viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>`, 32)
    expect(readPng(png)).toMatchObject({ width: 32, height: 32, opaque: false })
  })
})
