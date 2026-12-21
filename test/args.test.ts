import { describe, expect, it } from 'vitest'
import { parseArgs } from '../src/args'

describe('parseArgs', () => {
  it('defaults to generate with icons.config.json', () => {
    expect(parseArgs([])).toEqual({ command: 'generate', config: 'icons.config.json', dryRun: false })
  })
  it('reads generate options', () => {
    expect(parseArgs(['generate', '--config', 'x.json', '--dry-run'])).toEqual({ command: 'generate', config: 'x.json', dryRun: true })
    expect(parseArgs(['--dry-run'])).toMatchObject({ command: 'generate', dryRun: true })
  })
  it('reads check with an optional folder', () => {
    expect(parseArgs(['check'])).toEqual({ command: 'check', config: 'icons.config.json', dryRun: false })
    expect(parseArgs(['check', 'dist', '--config', 'x.json'])).toEqual({ command: 'check', config: 'x.json', dir: 'dist', dryRun: false })
  })
  it('reads help and version', () => {
    expect(parseArgs(['--help']).command).toBe('help')
    expect(parseArgs(['-h']).command).toBe('help')
    expect(parseArgs(['--version']).command).toBe('version')
    expect(parseArgs(['-v']).command).toBe('version')
  })
  it('rejects unknown options and stray arguments by name', () => {
    expect(() => parseArgs(['--nope'])).toThrow('--nope')
    expect(() => parseArgs(['--config'])).toThrow('--config')
    expect(() => parseArgs(['generate', 'extra'])).toThrow('extra')
    expect(() => parseArgs(['check', 'a', 'b'])).toThrow('b')
  })
})
