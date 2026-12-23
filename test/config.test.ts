import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ConfigError, loadConfig } from '../src/config'

const SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>'

function setup(config: unknown, files: Record<string, string> = { 'icon.svg': SQUARE }): string {
  const dir = mkdtempSync(join(tmpdir(), 'aik-config-'))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  const path = join(dir, 'icons.config.json')
  writeFileSync(path, typeof config === 'string' ? config : JSON.stringify(config))
  return path
}

function problems(path: string): string[] {
  try {
    loadConfig(path)
  } catch (e) {
    if (e instanceof ConfigError) return e.problems
    throw e
  }
  throw new Error('expected a ConfigError')
}

const ALL = {
  source: 'icon.svg',
  variants: { small: 'v/small.svg', foreground: 'v/fg.svg', monochrome: 'v/mono.svg' },
  background: '#1C1917',
  targets: {
    web: { out: 'public' },
    extension: { out: 'ext/icons', manifest: 'ext/manifest.json' },
    tauri: { out: 'src-tauri/icons', conf: 'src-tauri/tauri.conf.json' },
    android: { out: 'res', mirror: 'src-tauri/icons/android' },
    electron: { out: 'build' },
    linux: { out: 'packaging/hicolor', name: 'ai.example.app' },
  },
}
const ALL_FILES = { 'icon.svg': SQUARE, 'v/small.svg': SQUARE, 'v/fg.svg': SQUARE, 'v/mono.svg': SQUARE }

describe('loadConfig', () => {
  it('resolves every path from the config folder', () => {
    const path = setup(ALL, ALL_FILES)
    const dir = join(path, '..')
    const c = loadConfig(path)
    expect(c.root).toBe(dir)
    expect(c.sourcePath).toBe(join(dir, 'icon.svg'))
    expect(c.background).toBe('#1c1917')
    expect(c.variants.small?.text).toBe(SQUARE)
    expect(c.targets.web?.out).toBe(join(dir, 'public'))
    expect(c.targets.extension).toEqual({ out: join(dir, 'ext/icons'), manifest: join(dir, 'ext/manifest.json') })
    expect(c.targets.tauri).toEqual({ out: join(dir, 'src-tauri/icons'), conf: join(dir, 'src-tauri/tauri.conf.json') })
    expect(c.targets.android).toEqual({ out: join(dir, 'res'), mirror: join(dir, 'src-tauri/icons/android') })
    expect(c.targets.linux).toEqual({ out: join(dir, 'packaging/hicolor'), name: 'ai.example.app' })
  })

  it('reads the names, sizes and store icon of the extension', () => {
    const ext = (extra: object) => setup({ source: 'icon.svg', targets: { extension: { out: 'public', ...extra } } })
    const path = ext({ name: '{size}.png', sizes: [16, 128], store: 'store/icon.png' })
    expect(loadConfig(path).targets.extension).toEqual({ out: join(path, '../public'), name: '{size}.png', sizes: [16, 128], store: join(path, '../store/icon.png') })
    const off = ext({ store: false })
    expect(loadConfig(off).targets.extension).toEqual({ out: join(off, '../public'), store: false })
    for (const name of ['icon.png', '{size}.svg', 'a/{size}.png', 'a\\{size}.png', '{size}{size}.png', 3]) {
      expect(problems(ext({ name })), String(name)).toEqual([expect.stringMatching(/targets\.extension\.name/)])
    }
    for (const sizes of [[], 16, [0], [16.5], ['16'], [16, 16], [2048]]) {
      expect(problems(ext({ sizes })), JSON.stringify(sizes)).toEqual([expect.stringMatching(/targets\.extension\.sizes/)])
    }
    for (const store of [true, '', 3, 'store/icon.svg']) {
      expect(problems(ext({ store })), String(store)).toEqual([expect.stringMatching(/targets\.extension\.store/)])
    }
  })

  it('reads smallUpTo and rejects it when it makes no sense', () => {
    const base = { source: 'icon.svg', targets: { tauri: { out: 't' } } }
    expect(loadConfig(setup({ ...base, variants: { small: 'icon.svg' }, smallUpTo: 32 })).smallUpTo).toBe(32)
    for (const smallUpTo of [0, 16.5, '32']) {
      expect(problems(setup({ ...base, variants: { small: 'icon.svg' }, smallUpTo })), String(smallUpTo)).toEqual([expect.stringMatching(/smallUpTo/)])
    }
    expect(problems(setup({ ...base, smallUpTo: 32 }))).toEqual([expect.stringMatching(/smallUpTo.*variants\.small/)])
  })

  it('expands short colours', () => {
    expect(loadConfig(setup({ source: 'icon.svg', background: '#AbC', targets: { web: { out: 'p' } } })).background).toBe('#aabbcc')
  })

  it('reports every problem at once', () => {
    const p = problems(setup({ background: 'red', targets: { web: { out: 'p' }, ios: { out: 'x' }, linux: { out: 'l', name: 'a b' } } }))
    expect(p).toEqual(expect.arrayContaining([
      expect.stringMatching(/source/),
      expect.stringMatching(/background.*#rgb or #rrggbb/),
      expect.stringMatching(/targets\.ios/),
      expect.stringMatching(/targets\.linux\.name/),
    ]))
  })

  it('rejects colours with alpha, a missing source and a missing background', () => {
    expect(problems(setup({ source: 'icon.svg', background: '#00000080', targets: { web: { out: 'p' } } })))
      .toEqual([expect.stringMatching(/background.*opaque/)])
    expect(problems(setup({ source: 'nope.svg', background: '#000', targets: { web: { out: 'p' } } })))
      .toEqual([expect.stringMatching(/source.*nope\.svg/)])
    expect(problems(setup({ source: 'icon.svg', targets: { android: { out: 'r' } } })))
      .toEqual([expect.stringMatching(/background.*android/)])
    expect(problems(setup({ source: 'icon.svg', targets: { web: { out: 'p' } } })))
      .toEqual([expect.stringMatching(/background.*web/)])
  })

  it('needs at least one target, a linux name and an out for each target', () => {
    expect(problems(setup({ source: 'icon.svg', targets: {} }))).toEqual([expect.stringMatching(/targets/)])
    expect(problems(setup({ source: 'icon.svg', targets: { linux: { out: 'l' } } }))).toEqual([expect.stringMatching(/targets\.linux\.name/)])
    expect(problems(setup({ source: 'icon.svg', targets: { electron: {} } }))).toEqual([expect.stringMatching(/targets\.electron\.out/)])
  })

  it('names the variant that is not square', () => {
    const p = problems(setup({ source: 'icon.svg', variants: { small: 's.svg' }, targets: { electron: { out: 'b' } } },
      { 'icon.svg': SQUARE, 's.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 5"/>' }))
    expect(p).toEqual([expect.stringMatching(/variants\.small.*square/)])
  })

  it('rejects SVGs that resvg cannot read', () => {
    const p = problems(setup({ source: 'icon.svg', targets: { electron: { out: 'b' } } },
      { 'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect' }))
    expect(p).toEqual([expect.stringMatching(/source.*icon\.svg/)])
  })

  it('names the file when the JSON is broken or missing', () => {
    expect(problems(setup('{ nope'))).toEqual([expect.stringMatching(/icons\.config\.json/)])
    expect(() => loadConfig(join(tmpdir(), 'no-such-dir-aik', 'icons.config.json'))).toThrow(ConfigError)
  })
})
