import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig, type Config } from '../src/config'
import { decodePixels } from '../src/png'

const NS = 'xmlns="http://www.w3.org/2000/svg"'
/** Red rounded square with a white dot: transparent corners, opaque centre. */
export const ICON = `<svg ${NS} viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#ff0000"/><circle cx="50" cy="50" r="10" fill="#fff"/></svg>`
export const BLUE = `<svg ${NS} viewBox="0 0 100 100"><rect width="100" height="100" fill="#0000ff"/></svg>`
export const DOT = `<svg ${NS} viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" fill="#00ff00"/></svg>`

/** Writes the SVGs and a config into a new temp folder and loads it. */
export function makeConfig(config: Record<string, unknown>, files: Record<string, string> = {}): Config {
  const dir = mkdtempSync(join(tmpdir(), 'aik-'))
  for (const [name, text] of Object.entries({ 'icon.svg': ICON, ...files })) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  const path = join(dir, 'icons.config.json')
  writeFileSync(path, JSON.stringify({ source: 'icon.svg', background: '#000000', ...config }))
  return loadConfig(path)
}

export function pixel(png: Buffer, x: number, y: number): number[] {
  const { width, rgba } = decodePixels(png)
  const o = (y * width + x) * 4
  return [...rgba.subarray(o, o + 4)]
}
