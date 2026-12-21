import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Config } from '../config'
import { checkImage, error, show, warning, type Problem } from './files'

/** Every path in bundle.icon of tauri.conf.json exists and can be read. */
export function checkTauri(config: Config): Problem[] {
  const tauri = config.targets.tauri
  if (!tauri) return []
  const path = tauri.conf ?? join(dirname(tauri.out), 'tauri.conf.json')
  if (!existsSync(path)) return [warning(`${show(path, config.root)} not found: bundle.icon was not checked`)]
  let conf: { bundle?: { icon?: unknown } }
  try {
    conf = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    return [error(`${show(path, config.root)}: not valid JSON (${(e as Error).message})`)]
  }
  const icons = conf.bundle?.icon
  if (!Array.isArray(icons)) return [warning(`${show(path, config.root)}: no bundle.icon list`)]
  return icons
    .filter((i): i is string => typeof i === 'string')
    .flatMap((i) => checkImage(resolve(dirname(path), i), config.root, { context: 'bundle.icon in tauri.conf.json' }))
}
