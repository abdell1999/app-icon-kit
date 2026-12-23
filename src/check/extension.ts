import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Config } from '../config'
import { checkImage, error, show, warning, type Problem } from './files'

/** Every icon the extension's manifest.json names exists and has the size of its key. */
export function checkExtension(config: Config): Problem[] {
  const ext = config.targets.extension
  if (!ext) return []
  const path = ext.manifest ?? join(config.root, 'manifest.json')
  if (!existsSync(path)) return [warning(`${show(path, config.root)} not found: the extension manifest was not checked`)]
  let manifest: { icons?: unknown; action?: { default_icon?: unknown } }
  try {
    manifest = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    return [error(`${show(path, config.root)}: not valid JSON (${(e as Error).message})`)]
  }
  const base = dirname(path)
  const problems: Problem[] = []
  /** `/x` starts at the extension folder, not at the disk root. */
  const locate = (file: string) => resolve(base, file.replace(/^\/+/, ''))
  const checkMap = (value: unknown, field: string) => {
    if (typeof value === 'string') problems.push(...checkImage(locate(value), config.root, { context: field }))
    else if (value && typeof value === 'object') {
      for (const [size, file] of Object.entries(value)) {
        if (typeof file !== 'string') continue
        const n = Number(size)
        problems.push(...checkImage(locate(file), config.root, { ...(Number.isInteger(n) ? { sizes: [n] } : {}), context: `${field}.${size}` }))
      }
    }
  }
  checkMap(manifest.icons, 'icons')
  checkMap(manifest.action?.default_icon, 'action.default_icon')
  return problems
}
