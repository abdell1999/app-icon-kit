import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { FileSpec, TargetPlan } from '../src/files'
import { readPng } from '../src/png'
import { androidPlan } from '../src/targets/android'
import { DOT, makeConfig, pixel } from './fixtures'

const file = (plan: TargetPlan, path: string): FileSpec => {
  const f = plan.files.find((x) => x.path === path)
  if (!f) throw new Error(`no ${path}`)
  return f
}
const png = (plan: TargetPlan, path: string) => file(plan, path).render() as Buffer
const DENSITIES: [string, number, number][] = [['mdpi', 48, 108], ['hdpi', 72, 162], ['xhdpi', 96, 216], ['xxhdpi', 144, 324], ['xxxhdpi', 192, 432]]

function expectedPaths(mono: boolean): string[] {
  return [
    ...DENSITIES.flatMap(([d]) => [
      `mipmap-${d}/ic_launcher.png`, `mipmap-${d}/ic_launcher_round.png`, `mipmap-${d}/ic_launcher_foreground.png`,
      ...(mono ? [`mipmap-${d}/ic_launcher_monochrome.png`] : []),
    ]),
    'mipmap-anydpi-v26/ic_launcher.xml', 'mipmap-anydpi-v26/ic_launcher_round.xml', 'values/ic_launcher_background.xml',
  ]
}

describe('androidPlan', () => {
  const config = makeConfig({ background: '#1c1917', targets: { android: { out: 'res' } } })
  const [plan, store] = androidPlan(config)

  it('lists every density without monochrome', () => {
    expect(androidPlan(config)).toHaveLength(2)
    expect(plan!.target).toBe('android')
    expect(plan!.out).toBe(join(config.root, 'res'))
    expect(plan!.files.map((f) => f.path).sort()).toEqual(expectedPaths(false).sort())
  })

  it('draws each size, opaque where it must be', () => {
    for (const [d, legacy, layer] of DENSITIES) {
      expect(readPng(png(plan!, `mipmap-${d}/ic_launcher.png`))).toMatchObject({ width: legacy, opaque: true })
      expect(readPng(png(plan!, `mipmap-${d}/ic_launcher_round.png`)).width).toBe(legacy)
      expect(readPng(png(plan!, `mipmap-${d}/ic_launcher_foreground.png`))).toMatchObject({ width: layer, opaque: false })
    }
    expect(pixel(png(plan!, 'mipmap-xxxhdpi/ic_launcher_round.png'), 0, 0)[3]).toBe(0)
    expect(store!.out).toBe(config.root)
    expect(store!.files.map((f) => f.path)).toEqual(['play-store-512.png'])
    expect(readPng(png(store!, 'play-store-512.png'))).toMatchObject({ width: 512, colorType: 6, opaque: true })
  })

  it('writes the adaptive icon XML and the colour', () => {
    const xml = file(plan!, 'mipmap-anydpi-v26/ic_launcher.xml').render() as string
    expect(xml).toContain('<adaptive-icon')
    expect(xml).toContain('@color/ic_launcher_background')
    expect(xml).toContain('@mipmap/ic_launcher_foreground')
    expect(xml).not.toContain('monochrome')
    expect(file(plan!, 'mipmap-anydpi-v26/ic_launcher_round.xml').render()).toBe(xml)
    expect(file(plan!, 'values/ic_launcher_background.xml').render()).toContain('<color name="ic_launcher_background">#1C1917</color>')
  })

  it('adds monochrome layers and a mirror', () => {
    const c = makeConfig({ variants: { monochrome: 'm.svg' }, targets: { android: { out: 'res', mirror: 'tauri/android' } } }, { 'm.svg': DOT })
    const plans = androidPlan(c)
    expect(plans.map((p) => p.out)).toEqual([join(c.root, 'res'), join(c.root, 'tauri/android'), c.root])
    for (const p of plans.slice(0, 2)) expect(p.files.map((f) => f.path).sort()).toEqual(expectedPaths(true).sort())
    expect(file(plans[0]!, 'mipmap-anydpi-v26/ic_launcher.xml').render())
      .toContain('<monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>')
    expect(readPng(png(plans[0]!, 'mipmap-mdpi/ic_launcher_monochrome.png')).width).toBe(108)
  })
})
