/**
 * Etap 17, run B — a registry's facts are their own block, as ARP's reports are. They are never
 * people. The tier, the people count, the people order, the stats and the "First 100" mark never
 * read them: none of their modules reaches a facts module, directly or through another import (this
 * test walks the import graph from each). The gate decides first, from people alone; what a registry
 * says is added to the finished answer in one place (lib/gate-facts.ts), where exactly two rules may
 * change the decision: npm's security placeholder, and the caller's own `denyOn`.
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

/** Everything that reads, keeps, words or draws what a registry says. */
const FACTS_MODULES = [
  'lib/registry-docs.ts', 'lib/registry-facts.ts', 'lib/registry-facts-read.ts', 'lib/gate-facts.ts', 'lib/gate-answer.ts',
  'lib/config-check.ts', 'lib/config-check-data.ts', 'lib/config-check-client.ts', 'lib/config-checks.ts', 'lib/config-said.ts', 'lib/paste-rule.ts',
  'components/trust/RegistrySays.tsx', 'components/check/ConfigCheck.tsx', 'components/landing/ConfigDoor.tsx',
  'app/api/items/facts/route.ts', 'app/api/check/config/route.ts', 'app/api/check/said/route.ts', 'app/api/v1/gate/batch/route.ts',
]

// What counts, decides, orders or weighs: the tier, the gate's decision and lookup, the attestation
// reader, the people headline, block and order, the item tiles, the North Star, the stats route, the
// public record, the "First 100" mark and its read, and the central data layer every list is built from.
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
  'lib/items-list.ts',
  'lib/north-star.ts',
  'lib/public-record.ts',
  'lib/first-100.ts',
  'lib/first-100-data.ts',
  'lib/api-data.ts',
  'app/api/v1/stats/route.ts',
  'app/api/people/first-100/route.ts',
]

describe('no rule reads what a registry says', () => {
  it('every file named here exists', () => {
    for (const f of [...FACTS_MODULES, ...RULES]) expect(existsSync(path.join(SRC, f)), f).toBe(true)
  })
  for (const rule of RULES) {
    it(`${rule} never reaches it`, () => {
      const reached = reach(rule)
      expect(reached.size).toBeGreaterThan(0)
      expect(FACTS_MODULES.filter((m) => reached.has(m))).toEqual([])
    })
  }
  it('the agents list reaches only the shared document read, for its category labels (Etap 14c); nothing of the facts', () => {
    // lib/registry-docs.ts is one read of a registry's own document: the category words come from it, and so do the facts.
    const reached = reach('app/api/v1/agents/route.ts')
    expect(FACTS_MODULES.filter((m) => reached.has(m))).toEqual(['lib/registry-docs.ts'])
    expect(reached.has('lib/item-category-read.ts')).toBe(true)
  })
  it('the walker finds an import it should: the gate\'s whole answer reaches the facts, the decision does not', () => {
    const whole = reach('lib/gate-answer.ts')
    for (const m of ['lib/gate-facts.ts', 'lib/registry-facts-read.ts', 'lib/registry-docs.ts', 'lib/gate-any-id.ts']) expect(whole.has(m), m).toBe(true)
    for (const f of ['lib/trust-gate.ts', 'lib/gate-any-id.ts']) {
      expect(readFileSync(path.join(SRC, f), 'utf8'), f).not.toMatch(/registry-facts|registry-docs|gate-facts|securityHold|denyOn|deprecated|advisor/i)
    }
  })
  it('every surface that answers for the gate answers through the one function, so none can leave the facts out', () => {
    const src = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
    for (const f of ['lib/gate-route.ts', 'lib/mcp-gate-tool.ts', 'lib/gate-page-data.ts']) {
      expect(src(f), f).toMatch(/gateAnswerFor\(|gateAnswersFor\(/)
      expect(src(f), f).not.toMatch(/trustGateFor\(/)
    }
    const answer = src('lib/gate-answer.ts')
    expect(answer).toMatch(/const decided = await trustGateFor\(id, policy, \{ trustedWallets: ask\.trustedWallets \}\)\s*return withGateFacts\(await withGateLabels\(decided\), ask\.denyOn \?\? null, \{\}, versionNamedIn\(id\)\)/)
  })
  it('exactly three rules may change a decision, all in one function, and none touches a count', () => {
    const code = readFileSync(path.join(SRC, 'lib/gate-facts.ts'), 'utf8')
    const body = code.slice(code.indexOf('export async function withGateFacts'))
    expect(body.match(/decision = '/g)).toEqual(['decision = \'', 'decision = \'', 'decision = \''])
    expect(body).toMatch(/if \(facts\.securityHold === true\) \{\s*decision = 'deny'/)
    // Etap 19 A: the caller's named policy. It is asked only once people were read and left it open.
    expect(body).toMatch(/if \(facts\.securityHold !== true && isWarningsPolicy\(answer\.policy\)\) \{\s*if \(decision === 'unknown' && peopleWereRead\(answer\)\) \{/)
    expect(body).toMatch(/\} else if \(denyOn && denyOn\.length > 0 && facts\.status !== 'none'\) \{/)
    // What it returns is the answer it was given, with the decision, the reason, the stated policy and the three additions.
    expect(body).toMatch(/return \{\s*\.\.\.answer,\s*decision,\s*reason,\s*\.\.\.\(denyOn && denyOn\.length > 0 \? \{ policy: \{ \.\.\.answer\.policy, denyOn: \[\.\.\.denyOn\] \} \} : \{\}\),\s*facts,\s*warnings: warnings\.map\(\(w\) => w\.text\),\s*related,\s*\}/)
    expect(body).not.toMatch(/peopleVouching|peopleAgainst|tier|signal|summary/)
  })
  it('the facts\' own rule is pure: it imports no reader, no cache and nothing that counts', () => {
    const imports = [...readFileSync(path.join(SRC, 'lib/registry-facts.ts'), 'utf8').matchAll(/from\s*'([^']+)'/g)].map((m) => m[1]).sort()
    expect(imports).toEqual(['./item-address', './registry-docs', './version-written'])
    const reached = reach('lib/registry-facts.ts')
    for (const f of ['lib/agent-tier.ts', 'lib/trust-gate.ts', 'lib/attestation-reader.ts', 'lib/people-headline.ts']) expect(reached.has(f), f).toBe(false)
  })
})
