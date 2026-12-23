import { describe, expect, it } from 'vitest'
import type { FileSpec, TargetPlan } from '../src/files'
import { readIco } from '../src/ico'
import { readPng } from '../src/png'
import { extensionPlan } from '../src/targets/extension'
import { webPlan } from '../src/targets/web'
import { BLUE, DOT, makeConfig, pixel } from './fixtures'

const paths = (plan: TargetPlan) => plan.files.map((f) => f.path)
const file = (plan: TargetPlan, path: string): FileSpec => {
  const f = plan.files.find((x) => x.path === path)
  if (!f) throw new Error(`no ${path}`)
  return f
}
const png = (plan: TargetPlan, path: string): Buffer => file(plan, path).render() as Buffer

/** Every PNG has its declared size, and is opaque when it must be. */
function checkPngs(plan: TargetPlan) {
  for (const f of plan.files) {
    if (f.kind !== 'png') continue
    const info = readPng(f.render())
    expect([info.width, info.height], f.path).toEqual([f.size, f.size])
    if (f.opaque) expect(info.opaque, f.path).toBe(true)
  }
}

describe('webPlan', () => {
  it('lists the web files', () => {
    const plan = webPlan(makeConfig({ targets: { web: { out: 'public' } } }))
    expect(plan.target).toBe('web')
    expect(paths(plan)).toEqual([
      'favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png',
      'icon-maskable-192.png', 'icon-maskable-512.png',
    ])
    checkPngs(plan)
    expect(readIco(png(plan, 'favicon.ico'))).toEqual([16, 32, 48])
    expect(file(plan, 'favicon.svg').render()).toContain('rx="20"')
    expect(file(plan, 'apple-touch-icon.png')).toMatchObject({ size: 180, opaque: true })
    expect(file(plan, 'icon-512.png')).toMatchObject({ opaque: false })
    expect(pixel(png(plan, 'icon-maskable-512.png'), 5, 5)).toEqual([0, 0, 0, 255])
  })

  it('adds the monochrome icon and uses the foreground for maskable', () => {
    const plan = webPlan(makeConfig({ variants: { foreground: 'fg.svg', monochrome: 'mono.svg' }, targets: { web: { out: 'public' } } },
      { 'fg.svg': DOT, 'mono.svg': DOT }))
    expect(paths(plan)).toContain('icon-monochrome-512.png')
    checkPngs(plan)
    expect(pixel(png(plan, 'icon-maskable-512.png'), 256, 256)).toEqual([0, 255, 0, 255])
    expect(pixel(png(plan, 'icon-monochrome-512.png'), 256, 256)).toEqual([255, 255, 255, 255])
    expect(pixel(png(plan, 'icon-monochrome-512.png'), 5, 5)[3]).toBe(0)
  })

  it('takes favicon.svg from the small variant when there is one', () => {
    const plan = webPlan(makeConfig({ variants: { small: 'small.svg' }, targets: { web: { out: 'public' } } }, { 'small.svg': BLUE }))
    expect(file(plan, 'favicon.svg').render()).toBe(BLUE)
  })

  it('prints the manifest icons and the link tags', () => {
    const plan = webPlan(makeConfig({ variants: { monochrome: 'm.svg' }, targets: { web: { out: 'public' } } }, { 'm.svg': DOT }))
    const json = /\[[\s\S]*\]/.exec(plan.snippet ?? '')?.[0]
    const icons = JSON.parse(json ?? 'null') as { src: string; sizes: string; purpose?: string }[]
    expect(icons).toHaveLength(5)
    expect(icons).toContainEqual({ src: '/icon-512.png', sizes: '512x512', type: 'image/png' })
    expect(icons).toContainEqual({ src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' })
    expect(icons).toContainEqual({ src: '/icon-monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' })
    expect(plan.snippet).toContain('<link rel="icon" href="/favicon.ico" sizes="32x32">')
    expect(plan.snippet).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml">')
    expect(plan.snippet).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png">')
  })
})

describe('extensionPlan', () => {
  it('lists the extension files and draws the small ones from the small variant', () => {
    const plan = extensionPlan(makeConfig({ variants: { small: 'small.svg' }, targets: { extension: { out: 'ext/icons', manifest: 'ext/manifest.json' } } },
      { 'small.svg': BLUE }))
    expect(paths(plan)).toEqual(['icon-16.png', 'icon-32.png', 'icon-48.png', 'icon-128.png', 'store-icon-128.png'])
    checkPngs(plan)
    expect(pixel(png(plan, 'icon-16.png'), 8, 8)).toEqual([0, 0, 255, 255])
    expect(pixel(png(plan, 'icon-128.png'), 64, 64)).toEqual([255, 255, 255, 255])
    expect(pixel(png(plan, 'store-icon-128.png'), 8, 8)[3]).toBe(0)
    expect(JSON.parse(/\{[\s\S]*\}/.exec(plan.snippet ?? '')?.[0] ?? 'null').icons).toEqual({ 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' })
  })

  it('names the files, picks the sizes and moves the store icon as the config says', () => {
    const plan = extensionPlan(makeConfig({
      variants: { small: 'small.svg' },
      targets: { extension: { out: 'public/icon', name: '{size}.png', sizes: [16, 48, 96, 128], store: 'store/icon.png' } },
    }, { 'small.svg': BLUE }))
    expect(paths(plan).map((p) => p.split('\\').join('/'))).toEqual(['16.png', '48.png', '96.png', '128.png', '../../store/icon.png'])
    checkPngs(plan)
    expect(pixel(png(plan, '48.png'), 2, 2)).toEqual([0, 0, 255, 255])
    expect(pixel(png(plan, '96.png'), 48, 48)).toEqual([255, 255, 255, 255])
    expect(JSON.parse(/\{[\s\S]*\}/.exec(plan.snippet ?? '')?.[0] ?? 'null').icons).toEqual({ 16: 'public/icon/16.png', 48: 'public/icon/48.png', 96: 'public/icon/96.png', 128: 'public/icon/128.png' })
  })

  it('draws the 128 px icon once, with the store padding, when both are the same file', () => {
    const plan = extensionPlan(makeConfig({ targets: { extension: { out: 'public/icon', name: '{size}.png', store: 'public/icon/128.png' } } }))
    expect(paths(plan)).toEqual(['16.png', '32.png', '48.png', '128.png'])
    expect(pixel(png(plan, '128.png'), 64, 8)[3]).toBe(0)
    expect(plan.snippet).toContain('"128": "public/icon/128.png"')
  })

  it('writes the paths from public/ when the manifest is a build output', () => {
    const icons = (out: string, extra = {}) => {
      const plan = extensionPlan(makeConfig({ targets: { extension: { out, manifest: '.output/chrome-mv3/manifest.json', store: false, ...extra } } }))
      return JSON.parse(/\{[\s\S]*\}/.exec(plan.snippet ?? '')?.[0] ?? 'null').icons
    }
    expect(icons('public/icons')).toEqual({ 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' })
    expect(icons('src/public', { sizes: [16] })).toEqual({ 16: 'icon-16.png' })
  })

  it('leaves the store icon out with store: false', () => {
    const plan = extensionPlan(makeConfig({ targets: { extension: { out: 'public', name: 'icon{size}.png', store: false } } }))
    expect(paths(plan)).toEqual(['icon16.png', 'icon32.png', 'icon48.png', 'icon128.png'])
    expect(plan.snippet).not.toContain('store')
  })
})
