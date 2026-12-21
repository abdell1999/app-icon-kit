import { Resvg } from '@resvg/resvg-js'

export interface RenderOptions {
  /** Load the system fonts: only for SVGs with text, since results then depend on the fonts installed. */
  fonts?: boolean
}

/** Draws the SVG at `size` pixels wide, straight from the vector. */
export function renderPng(svg: string, size: number, opts: RenderOptions = {}): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
    font: { loadSystemFonts: !!opts.fonts },
  })
  return resvg.render().asPng()
}
