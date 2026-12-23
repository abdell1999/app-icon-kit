import { basename, dirname, relative } from 'node:path'
import type { Config } from '../config'
import { drawingFor, pngFile, type TargetPlan } from '../files'

/** The Chrome Web Store wants a 96×96 drawing inside a 128×128 icon. */
export const STORE_SCALE = 96 / 128
const SIZES = [16, 32, 48, 128]

export function extensionPlan(config: Config): TargetPlan {
  const ext = config.targets.extension
  if (!ext) throw new Error('no extension target')
  const sizes = ext.sizes ?? SIZES
  const fileName = (size: number) => (ext.name ?? 'icon-{size}.png').replace('{size}', String(size))
  const store = ext.store === false ? undefined : ext.store ? relative(ext.out, ext.store) : 'store-icon-128.png'
  // `store` can be the manifest's own 128 px icon: then that file is only drawn with the padding.
  const files = sizes.filter((size) => fileName(size) !== store).map((size) => pngFile(fileName(size), size, drawingFor(config, size)))
  if (store) files.push(pngFile(store, 128, config.source, { scale: STORE_SCALE }))
  const manifestDir = ext.manifest ? dirname(ext.manifest) : config.root
  const prefix = relative(manifestDir, ext.out).split('\\').join('/')
  const at = (name: string) => (prefix ? `${prefix}/${name}` : name)
  const icons = Object.fromEntries(sizes.map((size) => [size, at(fileName(size))]))
  const snippet = JSON.stringify({ icons }, null, 2)
  const note = store ? ` (${basename(store)} is for the Chrome Web Store listing)` : ''
  return { target: 'extension', out: ext.out, files, snippet: `manifest.json "icons"${note}:\n${snippet}` }
}
