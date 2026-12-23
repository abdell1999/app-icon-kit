import { packPng } from './png'
import { renderPng } from './render'

export interface SvgSource {
  text: string
  /** The SVG has a <text> element: it is drawn with the system fonts, so the result can change between machines. */
  hasText: boolean
}

export interface ComposeOptions {
  /** Side of the drawing as a fraction of the icon, centred. Default 1. */
  scale?: number
  /** Opaque colour painted under the drawing, edge to edge. */
  background?: string
  /** Crop the whole icon to a circle. */
  circle?: boolean
  /** Paint every visible pixel white, keeping its alpha. */
  monochrome?: boolean
}

function attr(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, 's').exec(tag)?.[2]
}

function length(value: string | undefined): number | undefined {
  if (value === undefined) return undefined
  const m = /^\s*([\d.]+)\s*(px)?\s*$/.exec(value)
  return m ? Number(m[1]) : undefined
}

/** Checks that `text` is a square SVG. `label` names it in errors (e.g. "source", "variants.small"). */
export function parseSvg(text: string, label: string): SvgSource {
  const root = /<svg\b[^>]*>/s.exec(text)?.[0]
  if (!root) throw new Error(`${label}: not an SVG (no <svg> element)`)
  const viewBox = attr(root, 'viewBox')
  if (viewBox !== undefined) {
    const parts = viewBox.trim().split(/[\s,]+/).map(Number)
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n)) || parts[2]! <= 0 || parts[3]! <= 0) {
      throw new Error(`${label}: invalid viewBox "${viewBox}"`)
    }
    if (parts[2] !== parts[3]) throw new Error(`${label}: must be square, viewBox is ${parts[2]}×${parts[3]}`)
  } else {
    const w = length(attr(root, 'width'))
    const h = length(attr(root, 'height'))
    if (w === undefined || h === undefined) throw new Error(`${label}: needs a viewBox (or width and height in px)`)
    if (w !== h) throw new Error(`${label}: must be square, it is ${w}×${h}`)
  }
  const linked = [...text.matchAll(/<image\b[^>]*?\s(?:xlink:)?href\s*=\s*(["'])(.*?)\1/gs)].map((m) => m[2]!).find((h) => !h.startsWith('data:'))
  if (linked !== undefined) throw new Error(`${label}: links the image "${linked.slice(0, 60)}"; embed it as a data: URI or draw it as paths`)
  return { text, hasText: /<text\b/.test(text) }
}

const sourceOptions = (src: SvgSource) => ({ fonts: src.hasText })

/** The PNG of `src` at `size` pixels with the options applied; straight from the source when there are none. */
export function draw(src: SvgSource, opts: ComposeOptions, size: number): Buffer {
  const plain = (opts.scale ?? 1) === 1 && !opts.background && !opts.circle && !opts.monochrome
  return packPng(plain ? renderPng(src.text, size, sourceOptions(src)) : renderPng(compose(src, opts, size), size))
}

/**
 * A new SVG, `size` pixels square, that draws `src` scaled, centred, over a background, cropped or as a
 * silhouette. `src` is first drawn on its own at its exact pixel size and placed as a PNG on whole pixels:
 * resvg would not draw images inside an SVG placed with <image>, and no resampling blurs the result.
 */
export function compose(src: SvgSource, opts: ComposeOptions, size: number): string {
  const side = Math.max(1, Math.round(size * (opts.scale ?? 1)))
  const offset = Math.floor((size - side) / 2)
  const png = renderPng(src.text, side, sourceOptions(src))
  const href = `data:image/png;base64,${png.toString('base64')}`
  const defs: string[] = []
  if (opts.circle) defs.push(`<clipPath id="c"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></clipPath>`)
  if (opts.monochrome) {
    defs.push('<filter id="m" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">'
      + '<feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0"/></filter>')
  }
  const background = opts.background ? `<rect width="${size}" height="${size}" fill="${opts.background}"/>` : ''
  const image = `<image x="${offset}" y="${offset}" width="${side}" height="${side}" href="${href}"${opts.monochrome ? ' filter="url(#m)"' : ''}/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`
    + (defs.length ? `<defs>${defs.join('')}</defs>` : '')
    + `<g${opts.circle ? ' clip-path="url(#c)"' : ''}>${background}${image}</g></svg>`
}
