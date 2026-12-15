/**
 * Etap 14c — a category is declared and never counts. The tier, the gate's decision, the people
 * order and the stats counts never read it: none of their modules reaches the category's modules,
 * directly or through another import (this test walks the import graph from each).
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

/** Every file reachable from `entry` (value and type imports alike, dynamic imports included). */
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

const CATEGORY_MODULES = ['lib/item-category.ts', 'lib/item-category-read.ts', 'lib/browse.ts', 'lib/use-labels.ts', 'lib/item-labels-data.ts', 'lib/check-read.ts', 'lib/gate-labels.ts', 'components/trust/ContextCategories.tsx']

// The rules: the tier, the gate's decision and lookup, the attestation reader, the people headline and
// order, the item tiles (the stats' items), the North Star and the stats route.
const RULES = [
  'lib/agent-tier.ts',
  'lib/trust-gate.ts',
  'lib/gate-any-id.ts',
  'lib/attestation-reader.ts',
  'lib/people-headline.ts',
  'lib/agent-list.ts',
  'lib/agent-list-sort.ts',
  'lib/item-tiles.ts',
  'lib/north-star.ts',
  'app/api/v1/stats/route.ts',
]

describe('no rule reads a category', () => {
  for (const rule of RULES) {
    it(`${rule} never reaches the category`, () => {
      const reached = reach(rule)
      expect(reached.size).toBeGreaterThan(0)
      expect(CATEGORY_MODULES.filter((m) => reached.has(m))).toEqual([])
    })
  }
  // Etap 14d: our own label lives in the seed file, which the rules import for addresses and groups.
  // No module a rule reaches reads it, other than the seed file that holds it.
  for (const rule of RULES) {
    it(`${rule} never reads our label for a seed`, () => {
      const readers = [...reach(rule)].filter((f) => f !== 'lib/seed-items.ts' && /ourCategory/.test(readFileSync(path.join(SRC, f), 'utf8')))
      expect(readers).toEqual([])
    })
  }
  it('the walker does find an import it should (self-check)', () => {
    expect(reach('lib/item-category-read.ts').has('lib/item-category.ts')).toBe(true)
    expect(reach('app/api/items/labels/route.ts').has('lib/item-category-read.ts')).toBe(true)
  })
})
