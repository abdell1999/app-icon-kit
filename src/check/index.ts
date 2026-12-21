import { resolve } from 'node:path'
import type { Config } from '../config'
import { plansFor } from '../plans'
import { checkAndroid } from './android'
import { checkExtension } from './extension'
import { checkFiles, type Problem } from './files'
import { checkTauri } from './tauri'
import { checkWeb } from './web'

export type { Problem } from './files'
export { checkFiles } from './files'
export { checkWeb } from './web'
export { checkExtension } from './extension'
export { checkTauri } from './tauri'
export { checkAndroid } from './android'

/**
 * Checks the generated icons and the files that point at them. `dir` is a built site to check instead of
 * the web target's out folder (the generated web files are then not checked one by one).
 */
export function check(config: Config, dir?: string): Problem[] {
  const web = config.targets.web
  const siteDir = dir ? resolve(dir) : web?.out
  const problems: Problem[] = []
  for (const plan of plansFor(config)) {
    if (plan.target === 'web' && siteDir !== plan.out) continue
    problems.push(...checkFiles(plan, config.root))
  }
  if (siteDir && (web || dir)) problems.push(...checkWeb(siteDir, config.root))
  problems.push(...checkExtension(config), ...checkTauri(config), ...checkAndroid(config))
  return problems
}
