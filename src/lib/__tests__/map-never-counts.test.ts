/**
 * Etap 16: the map draws what the readers say and changes nothing. No count, tier, decision, order,
 * stat or public answer reaches one of its modules, directly or through another import (this test
 * walks the import graph from each), so the tier, the gate, the 7 days, the dust floor and "one
 * person, one voice" are what they were.
 */

import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const SRC = path.join(__dirname, '..', '..')

function resolve(from: string, spec: string): string | null {
  let base: string
  if (spec.startsWith('@/')) base = path.join(SRC, spec.slice(2))
  else if (spec.startsWith('.')) base = path.join(path.dirname(from), spec)
  else return null
  for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
    const f = base + ext
    if (existsSync(f) && !f.endsWith('/') && /\.(ts|tsx)$/.test(f)) return f
  }
  return null
}

function reach(entry: string): Set<string> {
  const seen = new Set<string>()
  const todo = [path.join(SRC, entry)]
  while (todo.length) {
    const f = todo.pop()!
    if (seen.has(f)) continue
    seen.add(f)
    const code = readFileSync(f, 'utf8')
    const specs = [
      ...code.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]/g),
      ...code.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g),
    ].map((m) => m[1])
    for (const s of specs) {
      const r = resolve(f, s)
      if (r) todo.push(r)
    }
  }
  return new Set([...seen].map((f) => path.relative(SRC, f)))
}

const MAP_MODULES = readdirSync(path.join(SRC, 'lib')).filter((f) => /^(?:map-|repo-read|package-seeds)/.test(f)).map((f) => `lib/${f}`)

// What counts, decides, orders or weighs: the tier, the gate's decision and lookup, the attestation
// reader, the people headline and order, the item tiles, the North Star, the stats route, the
// public record's reader, the evaluator's weight and the central data layer every list is built from.
const RULES = [
  'lib/agent-tier.ts',
  'lib/agent-profile.ts',
  'lib/trust-gate.ts',
  'lib/gate-any-id.ts',
  'lib/attestation-reader.ts',
  'lib/people-headline.ts',
  'lib/people-block.ts',
  'lib/agent-list.ts',
  'lib/agent-list-sort.ts',
  'lib/item-tiles.ts',
  'lib/north-star.ts',
  'lib/public-record.ts',
  'lib/evaluator-score.ts',
  'lib/api-data.ts',
  'app/api/v1/stats/route.ts',
  'app/api/v1/gate/route.ts',
  'app/api/v1/agents/route.ts',
  'lib/mcp-gate-tool.ts',
  // Run 2: a list of tools is a map like any other, and the First 100 mark does not read it either.
  'lib/gate-route.ts',
  'lib/first-100.ts',
  'lib/first-100-data.ts',
]

describe('no rule and no public answer reads the map', () => {
  it('the map has modules to look for', () => expect(MAP_MODULES).toEqual(expect.arrayContaining(['lib/map-address.ts', 'lib/map-data.ts', 'lib/map-tools.ts', 'lib/map-first.ts', 'lib/map-home.ts', 'lib/repo-read.ts', 'lib/package-seeds.ts',
    'lib/map-list.ts', 'lib/map-share.ts', 'lib/map-svg.ts', 'lib/map-svg-store.ts'])))
  // Etap 19 A: the gate reads a command (`npx -y …`) with the reader of pasted configs. Two pure files: a text becomes an
  // address, and a name the listed tool it installs. They read no map, no repo and nobody, so they can count nothing.
  const ADDRESS_READER = ['lib/map-read.ts', 'lib/package-seeds.ts']
  const READS_A_COMMAND = new Set(['lib/gate-any-id.ts', 'app/api/v1/gate/route.ts', 'lib/mcp-gate-tool.ts', 'lib/gate-route.ts'])
  for (const rule of RULES) {
    it(`${rule} never reaches it`, () => {
      const reached = reach(rule)
      expect(reached.size).toBeGreaterThan(0)
      expect(MAP_MODULES.filter((m) => reached.has(m))).toEqual(READS_A_COMMAND.has(rule) ? ADDRESS_READER : [])
    })
  }
  it('what the gate reads a command with is pure: addresses in, an address out', () => {
    const reached = reach('lib/tool-command.ts')
    expect([...reached].sort()).toEqual(['lib/category-ids.ts', 'lib/item-address.ts', 'lib/map-read.ts', 'lib/package-readings.ts', 'lib/package-seeds.ts', 'lib/seed-items.ts', 'lib/shell-line.ts', 'lib/tlds.ts', 'lib/tool-command.ts', 'lib/version-written.ts'])
    for (const f of reached) expect(readFileSync(path.join(SRC, f), 'utf8'), f).not.toMatch(/\bfetch\(|graphql|process\.env|console\./)
  })
  it('and the map counts with the list\'s own readers', () => {
    const reached = reach('lib/map-data.ts')
    for (const m of ['lib/item-tiles.ts', 'lib/agent-tier.ts', 'lib/agents-page-data.ts']) expect(reached.has(m), m).toBe(true)
    expect(readFileSync(path.join(SRC, 'lib/map-data.ts'), 'utf8')).not.toMatch(/graphql|DUST_FLOOR|COUNTS_AFTER/)
  })
})
