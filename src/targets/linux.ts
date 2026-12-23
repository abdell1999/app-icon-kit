import { readFileSync } from 'node:fs'
import type { Config } from '../config'
import { drawingFor, pngFile, textFile, type TargetPlan } from '../files'

const SIZES = [16, 22, 24, 32, 48, 64, 128, 256, 512]

/** A hicolor icon theme tree; `out` is the hicolor folder itself. */
export function linuxPlan(config: Config): TargetPlan {
  const linux = config.targets.linux
  if (!linux) throw new Error('no linux target')
  const files = [
    ...SIZES.map((n) => pngFile(`${n}x${n}/apps/${linux.name}.png`, n, drawingFor(config, n))),
    textFile(`scalable/apps/${linux.name}.svg`, 'svg', readFileSync(config.sourcePath, 'utf8')),
  ]
  return { target: 'linux', out: linux.out, files, snippet: `.desktop file: Icon=${linux.name}` }
}
