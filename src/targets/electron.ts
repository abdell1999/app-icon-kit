import type { Config } from '../config'
import { icnsFile, icoFile, pngFile, type TargetPlan } from '../files'
import { ICNS_SIZES } from '../icns'
import { DESKTOP_ICO_SIZES } from './tauri'

/** The three files electron-builder looks for in its build resources folder. */
export function electronPlan(config: Config): TargetPlan {
  const electron = config.targets.electron
  if (!electron) throw new Error('no electron target')
  const src = config.source
  return {
    target: 'electron',
    out: electron.out,
    files: [icoFile('icon.ico', DESKTOP_ICO_SIZES, () => src), icnsFile('icon.icns', ICNS_SIZES, src), pngFile('icon.png', 512, src)],
  }
}
