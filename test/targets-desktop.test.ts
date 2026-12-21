import { describe, expect, it } from 'vitest'
import type { FileSpec, TargetPlan } from '../src/files'
import { readIcns } from '../src/icns'
import { readIco } from '../src/ico'
import { readPng } from '../src/png'
import { electronPlan } from '../src/targets/electron'
import { linuxPlan } from '../src/targets/linux'
import { tauriPlan } from '../src/targets/tauri'
import { makeConfig } from './fixtures'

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
