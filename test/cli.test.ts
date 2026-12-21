import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { main } from '../src/main'
import { makeConfig } from './fixtures'

function io(cwd: string) {
  const out: string[] = []
  const err: string[] = []
  return { out, err, io: { out: (s: string) => out.push(s), err: (s: string) => err.push(s), cwd } }
}

describe('main', () => {
  it('prints the package version', async () => {
    const t = io(process.cwd())
    const version = JSON.parse(readFileSync('package.json', 'utf8')).version
    expect(await main(['--version'], t.io)).toBe(0)
    expect(t.out).toEqual([version])
  })

  it('prints usage for help and for bad arguments', async () => {
    const t = io(process.cwd())
    expect(await main(['--help'], t.io)).toBe(0)
    expect(t.out.join('\n')).toContain('app-icon-kit')
    const bad = io(process.cwd())
    expect(await main(['--nope'], bad.io)).toBe(2)
    expect(bad.err.join('\n')).toContain('--nope')
  })

  it('lists every config problem and fails', async () => {
    const config = makeConfig({ targets: { web: { out: 'p' } } })
    const path = join(config.root, 'icons.config.json')
    writeFileSync(path, JSON.stringify({ background: 'red', targets: {} }))
    const t = io(config.root)
    expect(await main([], t.io)).toBe(1)
    expect(t.err.length).toBeGreaterThanOrEqual(3)
  })

  it('generates from the config in the working folder', async () => {
    const config = makeConfig({ targets: { electron: { out: 'build' } } })
    const t = io(config.root)
    expect(await main([], t.io)).toBe(0)
    expect(existsSync(join(config.root, 'build', 'icon.icns'))).toBe(true)
    expect(t.out).toContain(join('build', 'icon.ico'))
  })
})
