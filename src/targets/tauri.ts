import type { Config } from '../config'
import { drawingFor, icnsFile, icoFile, pngFile, type FileSpec, type TargetPlan } from '../files'
import { ICNS_SIZES } from '../icns'

/**
 * Sizes inside icon.ico for Windows desktop apps (Tauri and Electron). 32 goes first, as `tauri icon` does:
 * older Tauri versions use the first image, whatever its size, for the window and the tray.
 */
export const DESKTOP_ICO_SIZES = [32, 16, 24, 48, 64, 256]
const SQUARE_LOGOS = [30, 44, 71, 89, 107, 142, 150, 284, 310]

export function tauriPlan(config: Config): TargetPlan {
  const tauri = config.targets.tauri
  if (!tauri) throw new Error('no tauri target')
  const pick = (size: number) => drawingFor(config, size)
  const png = (path: string, size: number) => pngFile(path, size, pick(size))
  const files: FileSpec[] = [
    png('32x32.png', 32),
    png('64x64.png', 64),
    png('128x128.png', 128),
    png('128x128@2x.png', 256),
    png('icon.png', 512),
    icoFile('icon.ico', DESKTOP_ICO_SIZES, pick),
    icnsFile('icon.icns', ICNS_SIZES, pick),
    ...SQUARE_LOGOS.map((n) => png(`Square${n}x${n}Logo.png`, n)),
    png('StoreLogo.png', 50),
  ]
  const snippet = 'tauri.conf.json "bundle.icon":\n' + JSON.stringify(
    ['icons/32x32.png', 'icons/128x128.png', 'icons/128x128@2x.png', 'icons/icon.icns', 'icons/icon.ico'], null, 2)
  return { target: 'tauri', out: tauri.out, files, snippet }
}
