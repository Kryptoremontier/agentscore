/**
 * Etap 14h — "First 100" is a mark, never a weight. No count, tier, decision, order or stat reads
 * it: none of their modules reaches the mark's modules, directly or through another import (this
 * test walks the import graph from each), and the mark's own rule imports nothing but the two
 * constants it is defined by.
 */

import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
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

const MARK_MODULES = ['lib/first-100.ts', 'lib/first-100-data.ts', 'lib/use-first-100.ts', 'components/people/FirstMark.tsx', 'app/api/people/first-100/route.ts']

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
]

describe('no rule reads the "First 100" mark', () => {
  for (const rule of RULES) {
    it(`${rule} never reaches it`, () => {
      const reached = reach(rule)
      expect(reached.size).toBeGreaterThan(0)
      expect(MARK_MODULES.filter((m) => reached.has(m))).toEqual([])
    })
  }
  it('the gate decides before the mark is read: the decision\'s file never names it, the labels file adds it to a finished answer', () => {
    expect(readFileSync(path.join(SRC, 'lib/trust-gate.ts'), 'utf8')).not.toMatch(/first100|first-100|FirstHundred/)
    expect(readFileSync(path.join(SRC, 'lib/gate-any-id.ts'), 'utf8')).not.toMatch(/first100|first-100|FirstHundred/)
    expect(reach('lib/gate-labels.ts').has('lib/first-100-data.ts')).toBe(true) // the walker finds an import it should
  })
  it('the rule is defined by the two constants people count by, and imports nothing else', () => {
    const specs = [...readFileSync(path.join(SRC, 'lib/first-100.ts'), 'utf8').matchAll(/import[^'"]*?from\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
    expect(specs.sort()).toEqual(['./agent-tier', './trust-age'])
  })
  it('the mark\'s chip is not one of the two sides\' colours', () => {
    const chip = readFileSync(path.join(SRC, 'components/people/FirstMark.tsx'), 'utf8')
    expect(chip).not.toMatch(/#2ECC71|#EF6B6B|SIDE_COLOR|green|red-/i)
  })
})
