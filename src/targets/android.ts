import { dirname, relative } from 'node:path'
import type { Config } from '../config'
import { pngFile, textFile, type FileSpec, type TargetPlan } from '../files'

/** Adaptive icon layers are 108 dp; the launcher only promises to show the centre 66 dp. */
export const ADAPTIVE_SCALE = 66 / 108
/** Density, side of the legacy icon, side of an adaptive layer. */
const DENSITIES: [string, number, number][] = [
  ['mdpi', 48, 108], ['hdpi', 72, 162], ['xhdpi', 96, 216], ['xxhdpi', 144, 324], ['xxxhdpi', 192, 432],
]

function adaptiveXml(mono: boolean): string {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">',
    '  <background android:drawable="@color/ic_launcher_background"/>',
    '  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>',
    ...(mono ? ['  <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>'] : []),
    '</adaptive-icon>',
    '',
  ].join('\n')
}

/**
 * Launcher icons for an Android res folder, a second identical plan when `mirror` is set, and last the
 * Play Store icon in the folder that holds res (Android refuses loose files directly inside res/).
 */
export function androidPlan(config: Config): TargetPlan[] {
  const android = config.targets.android
  if (!android) throw new Error('no android target')
  const bg = config.background ?? '#000000'
  const src = config.source
  const fg = config.variants.foreground ?? src
  const mono = config.variants.monochrome
  const files: FileSpec[] = []
  for (const [d, legacy, layer] of DENSITIES) {
    files.push(
      pngFile(`mipmap-${d}/ic_launcher.png`, legacy, src, { background: bg }),
      pngFile(`mipmap-${d}/ic_launcher_round.png`, legacy, src, { background: bg, circle: true }),
      pngFile(`mipmap-${d}/ic_launcher_foreground.png`, layer, fg, { scale: ADAPTIVE_SCALE }),
    )
    if (mono) files.push(pngFile(`mipmap-${d}/ic_launcher_monochrome.png`, layer, mono, { scale: ADAPTIVE_SCALE, monochrome: true }))
  }
  const xml = adaptiveXml(!!mono)
  files.push(
    textFile('mipmap-anydpi-v26/ic_launcher.xml', 'xml', xml),
    textFile('mipmap-anydpi-v26/ic_launcher_round.xml', 'xml', xml),
    textFile('values/ic_launcher_background.xml', 'xml',
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">${bg.toUpperCase()}</color>\n</resources>\n`),
  )
  const snippet = 'AndroidManifest.xml <application>: android:icon="@mipmap/ic_launcher" android:roundIcon="@mipmap/ic_launcher_round"\n'
    + `play-store-512.png (Play Store listing) is written to ${relative(config.root, dirname(android.out)).split('\\').join('/') || '.'}, outside res/: a loose file inside res/ breaks the build.`
  const plans: TargetPlan[] = [{ target: 'android', out: android.out, files, snippet }]
  if (android.mirror) plans.push({ target: 'android', out: android.mirror, files })
  plans.push({ target: 'android', out: dirname(android.out), files: [pngFile('play-store-512.png', 512, src, { background: bg })] })
  return plans
}
