import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Config } from '../config'
import { error, show, type Problem } from './files'

function folders(res: string, prefix: string): string[] {
  return readdirSync(res, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (d.name === prefix || d.name.startsWith(`${prefix}-`)))
    .map((d) => join(res, d.name))
}

/** Does `@type/name` exist somewhere in the res folder? */
function resourceExists(res: string, type: string, name: string): boolean {
  if (type === 'color') {
    return folders(res, 'values').some((dir) => readdirSync(dir).some((f) =>
      f.endsWith('.xml') && new RegExp(`<color\\s+name="${name}"`).test(readFileSync(join(dir, f), 'utf8'))))
  }
  return folders(res, type).some((dir) => readdirSync(dir).some((f) => f.replace(/\.[^.]+$/, '') === name))
}

/** Every @mipmap, @drawable and @color that the adaptive icon XML files cite exists. */
export function checkAndroid(config: Config): Problem[] {
  const android = config.targets.android
  if (!android) return []
  const problems: Problem[] = []
  for (const res of [android.out, ...(android.mirror ? [android.mirror] : [])]) {
    const anydpi = join(res, 'mipmap-anydpi-v26')
    if (!existsSync(anydpi)) continue
    for (const file of readdirSync(anydpi).filter((f) => f.endsWith('.xml'))) {
      const xml = readFileSync(join(anydpi, file), 'utf8')
      for (const [, type, name] of xml.matchAll(/@(mipmap|drawable|color)\/([A-Za-z0-9_]+)/g)) {
        if (!resourceExists(res, type!, name!)) {
          problems.push(error(`${show(join(anydpi, file), config.root)}: @${type}/${name} does not exist`))
        }
      }
    }
  }
  return problems
}
