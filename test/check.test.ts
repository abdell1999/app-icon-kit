import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { check, type Problem } from '../src/check'
import type { Config } from '../src/config'
import { generate } from '../src/generate'
import { main } from '../src/main'
import { renderPng } from '../src/render'
import { makeConfig } from './fixtures'

const RED = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#f00"/></svg>'
const CIRCLE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'

const ICONS = [
  { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
  { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
  { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
]
const INDEX = `<!doctype html><html><head>
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
</head></html>`

function built(targets: Record<string, unknown>, opts: { index?: boolean } = {}): Config {
  const config = makeConfig({ targets })
  generate(config, { dryRun: false, log: () => {} })
  if (opts.index !== false && config.targets.web) {
    writeFileSync(join(config.targets.web.out, 'index.html'), INDEX)
    writeFileSync(join(config.targets.web.out, 'manifest.webmanifest'), JSON.stringify({ icons: ICONS }))
  }
  return config
}
const errors = (ps: Problem[]) => ps.filter((p) => p.level === 'error').map((p) => p.message)
const warnings = (ps: Problem[]) => ps.filter((p) => p.level === 'warning').map((p) => p.message)

describe('check web', () => {
  it('passes a fresh build with the printed snippets', () => {
    expect(check(built({ web: { out: 'public' } }))).toEqual([])
  })

  it('finds missing, wrong-sized and transparent files', () => {
    const config = built({ web: { out: 'public' } })
    const out = config.targets.web!.out
    rmSync(join(out, 'icon-512.png'))
    writeFileSync(join(out, 'icon-192.png'), renderPng(RED, 100))
    writeFileSync(join(out, 'apple-touch-icon.png'), renderPng(CIRCLE, 180))
    const e = errors(check(config))
    expect(e).toContainEqual(expect.stringMatching(/icon-512\.png.*missing/))
    expect(e).toContainEqual(expect.stringMatching(/icon-192\.png.*100.*192/))
    expect(e).toContainEqual(expect.stringMatching(/apple-touch-icon\.png.*transparen/))
  })

  it('needs a maskable icon and the 192 and 512 icons in the manifest', () => {
    const config = built({ web: { out: 'public' } })
    writeFileSync(join(config.targets.web!.out, 'manifest.webmanifest'), JSON.stringify({ icons: [ICONS[0]] }))
    const e = errors(check(config))
    expect(e).toContainEqual(expect.stringMatching(/maskable/))
    expect(e).toContainEqual(expect.stringMatching(/512/))
  })

  it('resolves manifest paths like a browser and only warns about remote ones', () => {
    const config = built({ web: { out: 'public' } })
    const out = config.targets.web!.out
    mkdirSync(join(out, 'app'))
    writeFileSync(join(out, 'index.html'), INDEX.replace('/manifest.webmanifest', 'app/manifest.webmanifest'))
    writeFileSync(join(out, 'app', 'manifest.webmanifest'), JSON.stringify({ icons: [
      { src: '../icon-192.png', sizes: '192x192' },
      { src: '/icon-512.png', sizes: '256x256' },
      { src: 'https://cdn.example/x.png', sizes: '512x512', purpose: 'maskable' },
    ] }))
    const ps = check(config)
    expect(errors(ps)).toEqual([expect.stringMatching(/icon-512\.png.*256x256.*512×512/), expect.stringMatching(/512/)])
    expect(warnings(ps)).toContainEqual(expect.stringMatching(/https:\/\/cdn\.example\/x\.png/))
  })

  it('only warns when there is no manifest, and checks a built folder given apart', () => {
    const config = built({ web: { out: 'public' } }, { index: false })
    const ps = check(config)
    expect(errors(ps)).toEqual([])
    expect(warnings(ps)).toEqual([expect.stringMatching(/no manifest found/)])
    const dist = join(config.root, 'dist')
    mkdirSync(dist)
    expect(errors(check(config, dist))).toContainEqual(expect.stringMatching(/favicon/))
  })
})

describe('check other targets', () => {
  it('finds a Tauri bundle icon that does not exist', () => {
    const config = built({ tauri: { out: 'src-tauri/icons' } })
    writeFileSync(join(config.root, 'src-tauri', 'tauri.conf.json'),
      JSON.stringify({ bundle: { icon: ['icons/32x32.png', 'icons/icon.icns', 'icons/icon.ico', 'icons/nope.png'] } }))
    expect(errors(check(config))).toEqual([expect.stringMatching(/nope\.png/)])
  })

  it('finds an adaptive icon that points at a missing resource', () => {
    const config = built({ android: { out: 'res' } })
    expect(check(config)).toEqual([])
    writeFileSync(join(config.root, 'res', 'mipmap-anydpi-v26', 'ic_launcher.xml'),
      '<adaptive-icon><background android:drawable="@color/ic_launcher_background"/><foreground android:drawable="@mipmap/nope"/></adaptive-icon>')
    expect(errors(check(config))).toEqual([expect.stringMatching(/@mipmap\/nope/)])
  })

  it('finds launcher icons left in another format, which Gradle refuses as duplicates', () => {
    const config = built({ android: { out: 'res' } })
    writeFileSync(join(config.root, 'res', 'mipmap-hdpi', 'ic_launcher.webp'), 'x')
    expect(errors(check(config))).toEqual([expect.stringMatching(/mipmap-hdpi\/ic_launcher\.webp.*duplicate/)])
    const lines: string[] = []
    generate(config, { dryRun: true, log: (l) => lines.push(l) })
    expect(lines).toContainEqual(expect.stringMatching(/warning: .*ic_launcher\.webp/))
  })

  it('reads /x in the extension manifest from the extension folder, as Chrome does', () => {
    const config = built({ extension: { out: 'ext/icons', manifest: 'ext/manifest.json' } })
    writeFileSync(join(config.root, 'ext/manifest.json'), JSON.stringify({ icons: { 16: '/icons/icon-16.png' }, action: { default_icon: '/icons/icon-32.png' } }))
    expect(errors(check(config))).toEqual([])
  })

  it('finds an extension icon the manifest names but does not exist', () => {
    const config = built({ extension: { out: 'ext/icons', manifest: 'ext/manifest.json' } })
    writeFileSync(join(config.root, 'ext', 'manifest.json'), JSON.stringify({
      icons: { 16: 'icons/icon-16.png', 64: 'icons/icon-64.png', 128: 'icons/icon-128.png' },
      action: { default_icon: { 32: 'icons/icon-32.png' } },
    }))
    expect(errors(check(config))).toEqual([expect.stringMatching(/icon-64\.png/)])
  })

  it('checks electron and linux files', () => {
    const config = built({ electron: { out: 'build' }, linux: { out: 'hicolor', name: 'app' } })
    expect(check(config)).toEqual([])
    writeFileSync(join(config.root, 'build', 'icon.icns'), 'nope')
    rmSync(join(config.root, 'hicolor', '48x48', 'apps', 'app.png'))
    expect(errors(check(config))).toEqual([expect.stringMatching(/icon\.icns/), expect.stringMatching(/48x48.*missing/)])
  })
})

describe('check command', () => {
  it('prints ok or the problems and sets the exit code', async () => {
    const config = built({ web: { out: 'public' } })
    const out: string[] = []
    const io = { out: (s: string) => out.push(s), err: (s: string) => out.push(s), cwd: config.root }
    expect(await main(['check'], io)).toBe(0)
    expect(out).toEqual(['ok'])
    rmSync(join(config.targets.web!.out, 'icon-512.png'))
    out.length = 0
    expect(await main(['check'], io)).toBe(1)
    expect(out[0]).toMatch(/^error: /)
  })
})
