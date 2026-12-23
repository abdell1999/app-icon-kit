import { describe, expect, it } from 'vitest'
import type { FileSpec, TargetPlan } from '../src/files'
import { readIcns } from '../src/icns'
import { readIco } from '../src/ico'
import { readPng } from '../src/png'
import { electronPlan } from '../src/targets/electron'
import { linuxPlan } from '../src/targets/linux'
import { tauriPlan } from '../src/targets/tauri'
import { BLUE, makeConfig, pixel } from './fixtures'

const paths = (plan: TargetPlan) => plan.files.map((f) => f.path)
const file = (plan: TargetPlan, path: string): FileSpec => {
  const f = plan.files.find((x) => x.path === path)
  if (!f) throw new Error(`no ${path}`)
  return f
}
function sizes(plan: TargetPlan): Record<string, number> {
  const out: Record<string, number> = {}
  for (const f of plan.files) if (f.kind === 'png') out[f.path] = readPng(f.render()).width
  return out
}

describe('tauriPlan', () => {
  const plan = tauriPlan(makeConfig({ targets: { tauri: { out: 'src-tauri/icons' } } }))

  it('lists every Tauri icon with its size', () => {
    expect(plan.target).toBe('tauri')
    expect(sizes(plan)).toEqual({
      '32x32.png': 32, '64x64.png': 64, '128x128.png': 128, '128x128@2x.png': 256, 'icon.png': 512,
      'Square30x30Logo.png': 30, 'Square44x44Logo.png': 44, 'Square71x71Logo.png': 71, 'Square89x89Logo.png': 89,
      'Square107x107Logo.png': 107, 'Square142x142Logo.png': 142, 'Square150x150Logo.png': 150,
      'Square284x284Logo.png': 284, 'Square310x310Logo.png': 310, 'StoreLogo.png': 50,
    })
    expect(paths(plan)).toContain('icon.ico')
    expect(paths(plan)).toContain('icon.icns')
    expect(plan.files).toHaveLength(17)
  })
  it('keeps transparency and packs ICO and ICNS', () => {
    expect(readPng(file(plan, 'icon.png').render() as Buffer).opaque).toBe(false)
    expect(readIco(file(plan, 'icon.ico').render() as Buffer)).toEqual([16, 24, 32, 48, 64, 256])
    expect(readIcns(file(plan, 'icon.icns').render() as Buffer)).toHaveLength(11)
  })
})

describe('electronPlan', () => {
  it('lists icon.ico, icon.icns and icon.png', () => {
    const plan = electronPlan(makeConfig({ targets: { electron: { out: 'build' } } }))
    expect(paths(plan)).toEqual(['icon.ico', 'icon.icns', 'icon.png'])
    expect(sizes(plan)).toEqual({ 'icon.png': 512 })
    expect(readIco(file(plan, 'icon.ico').render() as Buffer)).toEqual([16, 24, 32, 48, 64, 256])
    expect(readIcns(file(plan, 'icon.icns').render() as Buffer)).toHaveLength(11)
  })
})

describe('linuxPlan', () => {
  it('lays out the hicolor tree', () => {
    const plan = linuxPlan(makeConfig({ targets: { linux: { out: 'packaging/hicolor', name: 'dev.abdell.app' } } }))
    const expected: Record<string, number> = {}
    for (const n of [16, 22, 24, 32, 48, 64, 128, 256, 512]) expected[`${n}x${n}/apps/dev.abdell.app.png`] = n
    expect(sizes(plan)).toEqual(expected)
    expect(paths(plan)).toContain('scalable/apps/dev.abdell.app.svg')
    expect(file(plan, 'scalable/apps/dev.abdell.app.svg').render()).toContain('rx="20"')
  })
})

describe('small variant on desktop', () => {
  const config = makeConfig({
    variants: { small: 'small.svg' },
    targets: { tauri: { out: 't' }, electron: { out: 'e' }, linux: { out: 'l', name: 'app' } },
  }, { 'small.svg': BLUE })
  /** The corner is blue in the small drawing and transparent in the source. */
  const isSmall = (png: Buffer) => pixel(png, 0, 0)[2] === 255
  /** The PNG of each size packed in an ICO. */
  const frames = (ico: Buffer) => Object.fromEntries(readIco(ico).map((size, i) => {
    const at = 6 + i * 16
    const offset = ico.readUInt32LE(at + 12)
    return [size, isSmall(ico.subarray(offset, offset + ico.readUInt32LE(at + 8)))]
  }))

  it('draws up to 48 px from it, in PNG and ICO', () => {
    for (const plan of [tauriPlan(config), linuxPlan(config)]) {
      for (const f of plan.files) if (f.kind === 'png') expect(isSmall(f.render()), f.path).toBe(f.size <= 48)
    }
    for (const plan of [tauriPlan(config), electronPlan(config)]) {
      expect(frames(file(plan, 'icon.ico').render() as Buffer)).toEqual({ 16: true, 24: true, 32: true, 48: true, 64: false, 256: false })
    }
  })
  it('stops at smallUpTo', () => {
    const plan = tauriPlan(makeConfig({ variants: { small: 'small.svg' }, smallUpTo: 32, targets: { tauri: { out: 't' } } }, { 'small.svg': BLUE }))
    expect(frames(file(plan, 'icon.ico').render() as Buffer)).toEqual({ 16: true, 24: true, 32: true, 48: false, 64: false, 256: false })
    expect(isSmall(file(plan, 'Square44x44Logo.png').render() as Buffer)).toBe(false)
  })
  it('uses it in the ICNS too', () => {
    const plain = electronPlan(makeConfig({ targets: { electron: { out: 'e' } } }))
    const sizes = (p: TargetPlan) => readIcns(file(p, 'icon.icns').render() as Buffer).map((e) => e.size)
    expect(sizes(electronPlan(config))).toEqual(sizes(plain))
    expect((file(electronPlan(config), 'icon.icns').render() as Buffer).equals(file(plain, 'icon.icns').render() as Buffer)).toBe(false)
  })
})
