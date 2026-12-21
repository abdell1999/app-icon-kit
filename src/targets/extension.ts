import { dirname, relative } from 'node:path'
import type { Config } from '../config'
import { pngFile, type TargetPlan } from '../files'

/** The Chrome Web Store wants a 96×96 drawing inside a 128×128 icon. */
export const STORE_SCALE = 96 / 128

export function extensionPlan(config: Config): TargetPlan {
  const ext = config.targets.extension
  if (!ext) throw new Error('no extension target')
  const small = config.variants.small ?? config.source
  const files = [
    pngFile('icon-16.png', 16, small),
    pngFile('icon-32.png', 32, small),
    pngFile('icon-48.png', 48, small),
    pngFile('icon-128.png', 128, config.source),
    pngFile('store-icon-128.png', 128, config.source, { scale: STORE_SCALE }),
  ]
  const manifestDir = ext.manifest ? dirname(ext.manifest) : config.root
  const prefix = relative(manifestDir, ext.out).split('\\').join('/')
  const at = (name: string) => (prefix ? `${prefix}/${name}` : name)
  const icons = { 16: at('icon-16.png'), 32: at('icon-32.png'), 48: at('icon-48.png'), 128: at('icon-128.png') }
  const snippet = JSON.stringify({ icons }, null, 2)
  return { target: 'extension', out: ext.out, files, snippet: `manifest.json "icons" (store-icon-128.png is for the Chrome Web Store listing):\n${snippet}` }
}
