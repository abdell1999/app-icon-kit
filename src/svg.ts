export interface SvgSource {
  text: string
  /** The SVG has a <text> element: system fonts are not loaded, so the result could change between machines. */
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

const SIZE = 1000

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
  return { text, hasText: /<text\b/.test(text) }
}

/** A new SVG that draws `src` scaled, centred, over a background, cropped or as a silhouette. */
export function compose(src: SvgSource, opts: ComposeOptions): string {
  const scale = opts.scale ?? 1
  const side = SIZE * scale
  const offset = (SIZE - side) / 2
  const href = `data:image/svg+xml;base64,${Buffer.from(src.text, 'utf8').toString('base64')}`
  const defs: string[] = []
  if (opts.circle) defs.push(`<clipPath id="c"><circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="${SIZE / 2}"/></clipPath>`)
  if (opts.monochrome) {
    defs.push('<filter id="m" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">'
      + '<feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0"/></filter>')
  }
  const background = opts.background ? `<rect width="${SIZE}" height="${SIZE}" fill="${opts.background}"/>` : ''
  const image = `<image x="${offset}" y="${offset}" width="${side}" height="${side}" href="${href}"${opts.monochrome ? ' filter="url(#m)"' : ''}/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">`
    + (defs.length ? `<defs>${defs.join('')}</defs>` : '')
    + `<g${opts.circle ? ' clip-path="url(#c)"' : ''}>${background}${image}</g></svg>`
}
