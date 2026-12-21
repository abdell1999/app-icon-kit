import { Resvg } from '@resvg/resvg-js'

/** Draws the SVG at `size` pixels wide, straight from the vector. System fonts are not loaded. */
export function renderPng(svg: string, size: number): Buffer {
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } })
  return resvg.render().asPng()
}
