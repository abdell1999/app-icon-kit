import { Resvg } from '@resvg/resvg-js'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { parseSvg, type SvgSource } from './svg'

export type TargetName = 'web' | 'extension' | 'tauri' | 'android' | 'electron' | 'linux'
export const TARGET_NAMES: TargetName[] = ['web', 'extension', 'tauri', 'android', 'electron', 'linux']

export interface Config {
  /** Folder of the config file, absolute. Every path in the file is relative to it. */
  root: string
  source: SvgSource
  sourcePath: string
  variants: { small?: SvgSource; foreground?: SvgSource; monochrome?: SvgSource }
  /** Largest side, in pixels, drawn from `variants.small`; 48 when missing. */
  smallUpTo?: number
  /** Opaque colour, as #rrggbb in lower case. */
  background?: string
  targets: {
    web?: { out: string }
    extension?: {
      out: string
      manifest?: string
      /** File name with `{size}` in it; `icon-{size}.png` when missing. */
      name?: string
      /** Sides in pixels; 16, 32, 48 and 128 when missing. */
      sizes?: number[]
      /** Where the Chrome Web Store icon goes, absolute; false to leave it out. In `out` when missing. */
      store?: string | false
    }
    tauri?: { out: string; conf?: string }
    android?: { out: string; mirror?: string }
    electron?: { out: string }
    linux?: { out: string; name: string }
  }
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'))
    this.name = 'ConfigError'
  }
}

const VARIANTS = ['small', 'foreground', 'monochrome'] as const
const EXTRA_KEYS: Record<TargetName, string[]> = {
  web: [], extension: ['manifest', 'name', 'sizes', 'store'], tauri: ['conf'], android: ['mirror'], electron: [], linux: ['name'],
}
const LINUX_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

const EXTENSION_NAME = /^[^/\\{}]*\{size\}[^/\\{}]*\.png$/

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function colour(value: unknown, problems: string[]): string | undefined {
  if (typeof value !== 'string' || !/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
    problems.push('"background" must be a colour as #rgb or #rrggbb')
    return undefined
  }
  const hex = value.slice(1).toLowerCase()
  if (hex.length === 4 || hex.length === 8) {
    problems.push('"background" must be opaque: give #rgb or #rrggbb, without alpha')
    return undefined
  }
  return '#' + (hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex)
}

/** Reads and checks the config file and the SVGs it names. Throws ConfigError with every problem found. */
export function loadConfig(path: string): Config {
  const file = resolve(path)
  const root = dirname(file)
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    throw new ConfigError([`cannot read ${file}: ${(e as Error).message}`])
  }
  if (!isObject(raw)) throw new ConfigError([`${file} must hold a JSON object`])
  const problems: string[] = []

  const readSvg = (value: unknown, label: string): { svg: SvgSource; path: string } | undefined => {
    if (typeof value !== 'string' || value === '') {
      problems.push(`"${label}" must be the path of an SVG file`)
      return undefined
    }
    const p = resolve(root, value)
    let text: string
    try {
      text = readFileSync(p, 'utf8')
    } catch {
      problems.push(`"${label}": cannot read ${p}`)
      return undefined
    }
    try {
      const svg = parseSvg(text, `"${label}" (${value})`)
      // Drawn later inside another SVG, a file resvg cannot read would come out blank without any error.
      try {
        new Resvg(text, { font: { loadSystemFonts: false } })
      } catch (e) {
        throw new Error(`"${label}" (${value}): not a valid SVG: ${(e as Error).message}`)
      }
      return { svg, path: p }
    } catch (e) {
      problems.push((e as Error).message)
      return undefined
    }
  }

  const source = readSvg(raw.source, 'source')

  const variants: Config['variants'] = {}
  if (raw.variants !== undefined) {
    if (!isObject(raw.variants)) problems.push('"variants" must be an object')
    else {
      for (const key of Object.keys(raw.variants)) {
        if (!(VARIANTS as readonly string[]).includes(key)) problems.push(`"variants.${key}" is unknown (use ${VARIANTS.join(', ')})`)
      }
      for (const key of VARIANTS) {
        if (raw.variants[key] !== undefined) {
          const v = readSvg(raw.variants[key], `variants.${key}`)
          if (v) variants[key] = v.svg
        }
      }
    }
  }

  let smallUpTo: number | undefined
  if (raw.smallUpTo !== undefined) {
    if (!Number.isInteger(raw.smallUpTo) || (raw.smallUpTo as number) < 1) problems.push('"smallUpTo" must be a whole number of pixels')
    else if (!isObject(raw.variants) || raw.variants.small === undefined) problems.push('"smallUpTo" needs "variants.small"')
    else smallUpTo = raw.smallUpTo as number
  }

  const background = raw.background === undefined ? undefined : colour(raw.background, problems)

  const targets: Config['targets'] = {}
  if (!isObject(raw.targets) || Object.keys(raw.targets).length === 0) {
    problems.push('"targets" must name at least one of ' + TARGET_NAMES.join(', '))
  } else {
    for (const [name, value] of Object.entries(raw.targets)) {
      if (!(TARGET_NAMES as string[]).includes(name)) {
        problems.push(`"targets.${name}" is unknown (use ${TARGET_NAMES.join(', ')})`)
        continue
      }
      const t = name as TargetName
      if (!isObject(value)) {
        problems.push(`"targets.${t}" must be an object`)
        continue
      }
      for (const key of Object.keys(value)) {
        if (key !== 'out' && !EXTRA_KEYS[t].includes(key)) problems.push(`"targets.${t}.${key}" is unknown`)
      }
      if (typeof value.out !== 'string' || value.out === '') {
        problems.push(`"targets.${t}.out" must be a folder path`)
        continue
      }
      const out = resolve(root, value.out)
      const optionalPath = (key: string): string | undefined => {
        if (value[key] === undefined) return undefined
        if (typeof value[key] !== 'string' || value[key] === '') {
          problems.push(`"targets.${t}.${key}" must be a path`)
          return undefined
        }
        return resolve(root, value[key] as string)
      }
      if (t === 'linux') {
        if (typeof value.name !== 'string' || !LINUX_NAME.test(value.name)) {
          problems.push('"targets.linux.name" must be the app id, letters, digits, dots, dashes and underscores (e.g. "ai.example.app")')
        } else targets.linux = { out, name: value.name }
      } else if (t === 'extension') {
        const manifest = optionalPath('manifest')
        const ext: NonNullable<Config['targets']['extension']> = manifest ? { out, manifest } : { out }
        if (value.name !== undefined) {
          if (typeof value.name === 'string' && EXTENSION_NAME.test(value.name)) ext.name = value.name
          else problems.push('"targets.extension.name" must be a .png file name with {size} in it once (e.g. "icon-{size}.png")')
        }
        if (value.sizes !== undefined) {
          const sizes = Array.isArray(value.sizes) ? (value.sizes as unknown[]) : []
          const valid = sizes.filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 1024)
          if (valid.length > 0 && valid.length === sizes.length && new Set(valid).size === valid.length) ext.sizes = valid
          else problems.push('"targets.extension.sizes" must list different whole numbers from 1 to 1024')
        }
        if (value.store === false) ext.store = false
        else if (value.store !== undefined) {
          if (typeof value.store === 'string' && /\.png$/i.test(value.store)) ext.store = resolve(root, value.store)
          else problems.push('"targets.extension.store" must be the path of a .png file, or false to leave it out')
        }
        targets.extension = ext
      } else if (t === 'tauri') {
        const conf = optionalPath('conf')
        targets.tauri = conf ? { out, conf } : { out }
      } else if (t === 'android') {
        const mirror = optionalPath('mirror')
        targets.android = mirror ? { out, mirror } : { out }
      } else targets[t] = { out }
    }
  }

  for (const t of ['web', 'android'] as const) {
    if (isObject(raw.targets) && raw.targets[t] !== undefined && raw.background === undefined) {
      problems.push(`"background" is needed for the ${t} target (opaque colour behind apple-touch, maskable and adaptive icons)`)
    }
  }

  if (problems.length > 0 || !source) throw new ConfigError(problems)
  return { root, source: source.svg, sourcePath: source.path, variants, ...(smallUpTo ? { smallUpTo } : {}), ...(background ? { background } : {}), targets }
}
