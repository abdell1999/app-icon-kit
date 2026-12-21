import type { Config } from './config'
import type { TargetPlan } from './files'
import { androidPlan } from './targets/android'
import { electronPlan } from './targets/electron'
import { extensionPlan } from './targets/extension'
import { linuxPlan } from './targets/linux'
import { tauriPlan } from './targets/tauri'
import { webPlan } from './targets/web'

/** The plans of the configured targets, always in the order web, extension, tauri, android, electron, linux. */
export function plansFor(config: Config): TargetPlan[] {
  const t = config.targets
  return [
    ...(t.web ? [webPlan(config)] : []),
    ...(t.extension ? [extensionPlan(config)] : []),
    ...(t.tauri ? [tauriPlan(config)] : []),
    ...(t.android ? androidPlan(config) : []),
    ...(t.electron ? [electronPlan(config)] : []),
    ...(t.linux ? [linuxPlan(config)] : []),
  ]
}
