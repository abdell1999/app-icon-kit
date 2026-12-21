import { existsSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import type { FileSpec, TargetPlan } from '../files'
import { readIcns } from '../icns'
import { readIco } from '../ico'
import { readPng } from '../png'

export interface Problem {
  level: 'error' | 'warning'
  message: string
}

export const error = (message: string): Problem => ({ level: 'error', message })
export const warning = (message: string): Problem => ({ level: 'warning', message })

/** A path for messages: relative to `root` when inside it, always with forward slashes. */
export function show(path: string, root: string): string {
  const rel = relative(root, path)
  return (rel.startsWith('..') ? path : rel).split('\\').join('/')
}

/** Reads one image file and checks it against what is expected of it. */
export function checkImage(path: string, root: string, expect: { sizes?: number[]; opaque?: boolean; context?: string } = {}): Problem[] {
  const name = show(path, root) + (expect.context ? ` (${expect.context})` : '')
  if (!existsSync(path)) return [error(`${name}: missing`)]
  const data = readFileSync(path)
  const ext = extname(path).toLowerCase()
  try {
    if (ext === '.png') {
      const info = readPng(data)
      const problems: Problem[] = []
      if (expect.sizes && !(info.width === info.height && expect.sizes.includes(info.width))) {
        problems.push(error(`${name}: is ${info.width}×${info.height}, expected ${expect.sizes.map((s) => `${s}×${s}`).join(' or ')}`))
      }
      if (expect.opaque && info.opaque === false) problems.push(error(`${name}: has transparent pixels, it must be opaque`))
      if (expect.opaque && info.opaque === null) problems.push(warning(`${name}: interlaced PNG, opacity not checked`))
      return problems
    }
    if (ext === '.ico') {
      const sizes = readIco(data)
      const missing = (expect.sizes ?? []).filter((s) => !sizes.includes(s))
      return missing.length ? [error(`${name}: has ${sizes.join(', ')}, missing ${missing.join(', ')}`)] : []
    }
    if (ext === '.icns') {
      const sizes = readIcns(data).map((e) => e.size)
      const missing = (expect.sizes ?? []).filter((s) => !sizes.includes(s))
      return missing.length ? [error(`${name}: missing ${missing.join(', ')}`)] : []
    }
    return []
  } catch (e) {
    return [error(`${name}: cannot read it (${(e as Error).message})`)]
  }
}

/** Every file of the plan exists, and images have the declared sizes and opacity. */
export function checkFiles(plan: TargetPlan, root: string): Problem[] {
  return plan.files.flatMap((f: FileSpec) => {
    const path = join(plan.out, f.path)
    if (f.kind === 'png') return checkImage(path, root, { sizes: [f.size], opaque: f.opaque })
    if (f.kind === 'ico' || f.kind === 'icns') return checkImage(path, root, { sizes: f.sizes })
    return existsSync(path) ? [] : [error(`${show(path, root)}: missing`)]
  })
}
