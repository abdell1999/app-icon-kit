import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import type { Config } from './config'
import type { TargetPlan } from './files'
import { plansFor } from './plans'

export interface GenerateOptions {
  dryRun: boolean
  log: (line: string) => void
}

/**
 * Draws every file in memory first, so a failure leaves the disk untouched, then writes them. Only the
 * files on the plans are written; nothing else in the output folders is touched or deleted.
 */
export function generate(config: Config, opts: GenerateOptions, plans: TargetPlan[] = plansFor(config)): { written: string[] } {
  const svgs = [['source', config.source], ...Object.entries(config.variants).map(([k, v]) => [`variants.${k}`, v])] as const
  for (const [label, svg] of svgs) {
    if (svg && typeof svg === 'object' && svg.hasText) {
      opts.log(`warning: ${label} uses <text>; system fonts are not loaded, so the render may differ from the browser. Convert text to paths.`)
    }
  }

  const files = plans.flatMap((plan) => plan.files.map((f) => ({ path: join(plan.out, f.path), render: f.render })))
  const rendered = opts.dryRun ? files.map((f) => ({ path: f.path, data: undefined })) : files.map((f) => ({ path: f.path, data: f.render() }))

  for (const { path, data } of rendered) {
    if (data !== undefined) {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, data)
    }
    opts.log(relative(config.root, path))
  }
  for (const plan of plans) {
    if (plan.snippet) opts.log(`\n${plan.snippet}`)
  }
  return { written: rendered.map((r) => r.path) }
}
