import { readFileSync } from 'node:fs'
import type { Config } from '../config'
import { icoFile, pngFile, textFile, type FileSpec, type TargetPlan } from '../files'

/** Side of the drawing in a maskable icon: the safe zone is a circle of 80 % of the side. */
export const MASKABLE_SCALE = 0.8

export function webPlan(config: Config): TargetPlan {
  const web = config.targets.web
  if (!web) throw new Error('no web target')
  const bg = config.background ?? '#000000'
  const small = config.variants.small ?? config.source
  const fg = config.variants.foreground ?? config.source
  const mono = config.variants.monochrome
  const files: FileSpec[] = [
    icoFile('favicon.ico', [16, 32, 48], () => small),
    textFile('favicon.svg', 'svg', readFileSync(config.sourcePath, 'utf8')),
    pngFile('apple-touch-icon.png', 180, config.source, { background: bg }),
    pngFile('icon-192.png', 192, config.source),
    pngFile('icon-512.png', 512, config.source),
    pngFile('icon-maskable-192.png', 192, fg, { scale: MASKABLE_SCALE, background: bg }),
    pngFile('icon-maskable-512.png', 512, fg, { scale: MASKABLE_SCALE, background: bg }),
  ]
  if (mono) files.push(pngFile('icon-monochrome-512.png', 512, mono, { scale: MASKABLE_SCALE, monochrome: true }))

  const icons = files
    .filter((f) => f.kind === 'png' && f.path.startsWith('icon-'))
    .map((f) => {
      const size = f.kind === 'png' ? f.size : 0
      const purpose = f.path.includes('maskable') ? 'maskable' : f.path.includes('monochrome') ? 'monochrome' : undefined
      return { src: `/${f.path}`, sizes: `${size}x${size}`, type: 'image/png', ...(purpose ? { purpose } : {}) }
    })
  const snippet = [
    'Web manifest "icons":',
    JSON.stringify(icons, null, 2),
    '',
    'In the <head> of the HTML:',
    '<link rel="icon" href="/favicon.ico" sizes="32x32">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    'Paths assume the site is served at the root; add the base path if it is not.',
  ].join('\n')
  return { target: 'web', out: web.out, files, snippet }
}
