export interface Args {
  command: 'generate' | 'check' | 'help' | 'version'
  config: string
  /** Folder to check instead of the configured outputs (e.g. a built site). */
  dir?: string
  dryRun: boolean
}

export const USAGE = `Usage: app-icon-kit [generate] [--config <file>] [--dry-run]
       app-icon-kit check [dir] [--config <file>]

  generate      Draw every icon of the configured targets (default command)
  check [dir]   Check the icons and the files that point at them; dir is a built site to check instead
  --config      Config file (default: icons.config.json)
  --dry-run     List what generate would write, without writing
  -h, --help    Show this help
  -v, --version Show the version`

export function parseArgs(argv: string[]): Args {
  const args: Args = { command: 'generate', config: 'icons.config.json', dryRun: false }
  const positional: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === '--help' || a === '-h') return { ...args, command: 'help' }
    if (a === '--version' || a === '-v') return { ...args, command: 'version' }
    if (a === '--dry-run') args.dryRun = true
    else if (a === '--config') {
      const v = argv[++i]
      if (v === undefined || v.startsWith('-')) throw new Error('--config needs a file path')
      args.config = v
    } else if (a.startsWith('-')) throw new Error(`unknown option ${a}`)
    else positional.push(a)
  }
  const [first, ...rest] = positional
  if (first === 'check') {
    args.command = 'check'
    if (rest.length > 1) throw new Error(`unexpected argument ${rest[1]}`)
    if (rest[0] !== undefined) args.dir = rest[0]
  } else if (first === 'generate') {
    if (rest.length > 0) throw new Error(`unexpected argument ${rest[0]}`)
  } else if (first !== undefined) throw new Error(`unexpected argument ${first}`)
  return args
}
