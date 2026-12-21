import type { Config } from '../config'
import { icnsFile, icoFile, pngFile, type FileSpec, type TargetPlan } from '../files'
import { ICNS_SIZES } from '../icns'

/** Sizes inside icon.ico for Windows desktop apps (Tauri and Electron). */
export const DESKTOP_ICO_SIZES = [16, 24, 32, 48, 64, 256]
const SQUARE_LOGOS = [30, 44, 71, 89, 107, 142, 150, 284, 310]

export function tauriPlan(config: Config): TargetPlan {
  const tauri = config.targets.tauri
  if (!tauri) throw new Error('no tauri target')
  const src = config.source
  const files: FileSpec[] = [
    pngFile('32x32.png', 32, src),
    pngFile('64x64.png', 64, src),
    pngFile('128x128.png', 128, src),
    pngFile('128x128@2x.png', 256, src),
    pngFile('icon.png', 512, src),
    icoFile('icon.ico', DESKTOP_ICO_SIZES, () => src),
    icnsFile('icon.icns', ICNS_SIZES, src),
    ...SQUARE_LOGOS.map((n) => pngFile(`Square${n}x${n}Logo.png`, n, src)),
    pngFile('StoreLogo.png', 50, src),
  ]
  const snippet = 'tauri.conf.json "bundle.icon":\n' + JSON.stringify(
    ['icons/32x32.png', 'icons/128x128.png', 'icons/128x128@2x.png', 'icons/icon.icns', 'icons/icon.ico'], null, 2)
  return { target: 'tauri', out: tauri.out, files, snippet }
}
