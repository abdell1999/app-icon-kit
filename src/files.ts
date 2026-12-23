import type { Config, TargetName } from './config'
import { writeIcns } from './icns'
import { writeIco } from './ico'
import { draw, type ComposeOptions, type SvgSource } from './svg'

export type FileSpec =
  | { path: string; kind: 'png'; size: number; opaque: boolean; render: () => Buffer }
  | { path: string; kind: 'ico' | 'icns'; sizes: number[]; render: () => Buffer }
  | { path: string; kind: 'svg' | 'xml'; render: () => string }

export interface TargetPlan {
  target: TargetName
  /** Absolute folder the paths are relative to. */
  out: string
  files: FileSpec[]
  /** Text to paste into the app's own files (manifest, HTML), printed after generating. */
  snippet?: string
}

/** Default of `smallUpTo`. */
const SMALL_UP_TO = 48

/** The drawing to use for an icon of `size` pixels. */
export function drawingFor(config: Config, size: number): SvgSource {
  return size <= (config.smallUpTo ?? SMALL_UP_TO) ? config.variants.small ?? config.source : config.source
}

/** A PNG drawn from `svg`. `opaque` says it must have no transparent pixel (true whenever a background is set). */
export function pngFile(path: string, size: number, svg: SvgSource, opts: ComposeOptions = {}): FileSpec {
  return { path, kind: 'png', size, opaque: !!opts.background && !opts.circle, render: () => draw(svg, opts, size) }
}

export function icoFile(path: string, sizes: number[], pick: (size: number) => SvgSource): FileSpec {
  return { path, kind: 'ico', sizes, render: () => writeIco(sizes.map((size) => ({ size, png: draw(pick(size), {}, size) }))) }
}

export function icnsFile(path: string, sizes: number[], pick: (size: number) => SvgSource): FileSpec {
  return { path, kind: 'icns', sizes, render: () => writeIcns(sizes.map((size) => ({ size, png: draw(pick(size), {}, size) }))) }
}

export function textFile(path: string, kind: 'svg' | 'xml', text: string): FileSpec {
  return { path, kind, render: () => text }
}
