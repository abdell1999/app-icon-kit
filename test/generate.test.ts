import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Config } from '../src/config'
import { generate } from '../src/generate'
import { plansFor } from '../src/plans'
import { DOT, makeConfig } from './fixtures'

const ALL_TARGETS = {
  web: { out: 'public' },
  extension: { out: 'ext/icons' },
  tauri: { out: 'src-tauri/icons' },
  android: { out: 'android/res', mirror: 'src-tauri/icons/android' },
  electron: { out: 'build' },
  linux: { out: 'packaging/hicolor', name: 'dev.abdell.app' },
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}
function expectedFiles(config: Config): string[] {
  return plansFor(config).flatMap((p) => p.files.map((f) => join(p.out, f.path))).sort()
}
const generated = (config: Config) => walk(config.root).filter((p) => !/\.(svg|json)$/.test(p) || /(public|apps)[\\/]/.test(p)).sort()

describe('plansFor', () => {
  it('keeps the target order and only the configured ones', () => {
    const c = makeConfig({ targets: { linux: { out: 'l', name: 'a' }, web: { out: 'p' }, tauri: { out: 't' } } })
    expect(plansFor(c).map((p) => p.target)).toEqual(['web', 'tauri', 'linux'])
  })
})

describe('generate', () => {
  it('writes exactly the planned files and logs them with the snippets', () => {
    const config = makeConfig({ targets: ALL_TARGETS })
    const lines: string[] = []
    const { written } = generate(config, { dryRun: false, log: (l) => lines.push(l) })
    expect(written.sort()).toEqual(expectedFiles(config))
    expect(generated(config)).toEqual(expectedFiles(config))
    expect(lines).toContain(join('public', 'favicon.ico'))
    expect(lines.join('\n')).toContain('Web manifest "icons"')
  })

  it('writes nothing on a dry run but lists the same', () => {
    const config = makeConfig({ targets: ALL_TARGETS })
    const { written } = generate(config, { dryRun: true, log: () => {} })
    expect(written.sort()).toEqual(expectedFiles(config))
    expect(existsSync(join(config.root, 'public'))).toBe(false)
  })

  it('leaves other files alone and is repeatable byte for byte', () => {
    const config = makeConfig({ targets: { web: { out: 'public' }, android: { out: 'res' } } })
    mkdirSync(join(config.root, 'public'))
    writeFileSync(join(config.root, 'public', 'robots.txt'), 'User-agent: *')
    const first = generate(config, { dryRun: false, log: () => {} }).written
    const bytes = first.map((p) => readFileSync(p))
    generate(config, { dryRun: false, log: () => {} })
    expect(readFileSync(join(config.root, 'public', 'robots.txt'), 'utf8')).toBe('User-agent: *')
    first.forEach((p, i) => expect(readFileSync(p).equals(bytes[i]!), relative(config.root, p)).toBe(true))
  })

  it('writes nothing when one file fails to render', () => {
    const config = makeConfig({ targets: { web: { out: 'public' }, electron: { out: 'build' } } })
    const [web, electron] = plansFor(config)
    const failing = { ...electron!, files: [...electron!.files, { path: 'x.png', kind: 'svg' as const, render: (): string => { throw new Error('boom') } }] }
    expect(() => generate(config, { dryRun: false, log: () => {} }, [web!, failing])).toThrow('boom')
    expect(existsSync(join(config.root, 'public'))).toBe(false)
    expect(existsSync(join(config.root, 'build'))).toBe(false)
  })

  it('warns about text in the SVGs', () => {
    const text = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text>A</text></svg>'
    const config = makeConfig({ variants: { monochrome: 'm.svg' }, targets: { electron: { out: 'b' } } }, { 'm.svg': text, 'icon.svg': DOT })
    const lines: string[] = []
    generate(config, { dryRun: true, log: (l) => lines.push(l) })
    expect(lines).toContainEqual(expect.stringMatching(/warning: variants\.monochrome uses <text>/))
  })
})
