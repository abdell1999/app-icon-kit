import { basename, dirname, relative } from 'node:path'
import type { Config } from '../config'
import { drawingFor, pngFile, type TargetPlan } from '../files'

/** The Chrome Web Store wants a 96×96 drawing inside a 128×128 icon. */
export const STORE_SCALE = 96 / 128
const SIZES = [16, 32, 48, 128]

const segments = (path: string) => path.split('\\').join('/').split('/').filter(Boolean)

/** The icon folder as the manifest names it. */
function iconFolder(root: string, manifestDir: string, out: string): string {
  const fromManifest = segments(relative(manifestDir, out))
  if (fromManifest[0] !== '..') return fromManifest.join('/')
  // A manifest outside the icons' folder is a build output (WXT, Vite), which copies the contents of public/ to its root.
  const fromRoot = segments(relative(root, out))
  const at = fromRoot.lastIndexOf('public')
  return (at < 0 ? fromManifest : fromRoot.slice(at + 1)).join('/')
}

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
  const prefix = iconFolder(config.root, manifestDir, ext.out)
  const at = (name: string) => (prefix ? `${prefix}/${name}` : name)
  const icons = Object.fromEntries(sizes.map((size) => [size, at(fileName(size))]))
  const snippet = JSON.stringify({ icons }, null, 2)
  const note = store ? ` (${basename(store)} is for the Chrome Web Store listing)` : ''
  return { target: 'extension', out: ext.out, files, snippet: `manifest.json "icons"${note}:\n${snippet}` }
}
