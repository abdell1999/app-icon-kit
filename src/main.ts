import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs, USAGE, type Args } from './args'
import { check } from './check'
import { ConfigError, loadConfig } from './config'
import { generate } from './generate'

export interface Io {
  out: (s: string) => void
  err: (s: string) => void
  cwd: string
}

function version(): string {
  // ../package.json from both src/main.ts and dist/cli.js.
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
}

/** Runs the CLI and returns its exit code: 0 ok, 1 config or check problems, 2 bad arguments. */
export async function main(argv: string[], io: Io): Promise<number> {
  let args: Args
  try {
    args = parseArgs(argv)
  } catch (e) {
    io.err(`✗ ${(e as Error).message}`)
    io.err(USAGE)
    return 2
  }
  if (args.command === 'help') {
    io.out(USAGE)
    return 0
  }
  if (args.command === 'version') {
    io.out(version())
    return 0
  }
  try {
    const config = loadConfig(resolve(io.cwd, args.config))
    if (args.command === 'check') {
      const problems = check(config, args.dir ? resolve(io.cwd, args.dir) : undefined)
      for (const p of problems) io.out(`${p.level}: ${p.message}`)
      if (problems.length === 0) io.out('ok')
      return problems.some((p) => p.level === 'error') ? 1 : 0
    }
    const { written } = generate(config, { dryRun: args.dryRun, log: io.out })
    io.out(`\n${args.dryRun ? 'Would write' : 'Wrote'} ${written.length} files.`)
    return 0
  } catch (e) {
    if (e instanceof ConfigError) {
      for (const p of e.problems) io.err(`✗ ${p}`)
      return 1
    }
    io.err(`✗ ${(e as Error).message}`)
    return 1
  }
}
