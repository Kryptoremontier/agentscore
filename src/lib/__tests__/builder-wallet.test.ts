/**
 * Etap 17: say who is speaking. The wallet that owns AgentScore carries "builds AgentScore" wherever
 * a person is listed, and `people[].buildsAgentScore` in the gate's answer. It changes no count: the
 * builder is one person like any other.
 */
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { BUILDS_AGENTSCORE, buildsAgentScore } from '../builder-wallet'
import { ADMIN_WALLET } from '../constants'
import { withGateLabels } from '../gate-labels'
import { GATE_ANSWER_FIELDS } from '../gate-docs'
import { calculateAgentTier } from '../agent-tier'
import { aggregateAttestations, type RawAttestation } from '../attestation-reader'
import { summarizeAttesters, summarizeAgainst } from '../agent-profile'
import { BuilderMark } from '../../components/people/BuilderMark'

const SRC = path.join(__dirname, '..', '..')
const OTHER = '0x00000000000000000000000000000000000000Ad'

describe('the label', () => {
  it('is the admin wallet the app already knows, letter case folded, and nobody else', () => {
    expect(BUILDS_AGENTSCORE).toBe('builds AgentScore')
    expect(buildsAgentScore(ADMIN_WALLET)).toBe(true)
    expect(buildsAgentScore(ADMIN_WALLET.toLowerCase())).toBe(true)
    expect(buildsAgentScore(ADMIN_WALLET.toUpperCase().replace('0X', '0x'))).toBe(true)
    for (const w of [OTHER, '', null, undefined, `${ADMIN_WALLET}0`, ADMIN_WALLET.slice(0, -1)]) expect(buildsAgentScore(w)).toBe(false)
  })
  it('is drawn for that wallet only: small, neutral, neither side\'s colour and no amber', () => {
    const html = renderToStaticMarkup(createElement(BuilderMark, { wallet: ADMIN_WALLET.toLowerCase() }))
    expect(html).toContain('data-testid="builder-mark"')
    expect(html).toContain('builds AgentScore')
    expect(renderToStaticMarkup(createElement(BuilderMark, { wallet: OTHER }))).toBe('')
    expect(readFileSync(path.join(SRC, 'components/people/BuilderMark.tsx'), 'utf8')).not.toMatch(/#2ECC71|#EF6B6B|#C8963C|SIDE_COLOR|green|red-|amber/i)
  })
  it('is in the People block, on the gate page and on the public record', () => {
    for (const f of ['components/trust/PeopleBlock.tsx', 'components/gate/GateLive.tsx', 'components/people/PublicRecord.tsx']) {
      expect(readFileSync(path.join(SRC, f), 'utf8'), f).toMatch(/<BuilderMark wallet=\{/)
    }
  })
})

describe('the gate answer', () => {
  const person = (wallet: string) => ({ name: null, wallet, side: 'trust' as const, context: 'AI / Coding', since: null, counts: true, countsFrom: null })
  it('people[].buildsAgentScore: true or false, after every older key; nothing else moves', async () => {
    const answer = { decision: 'allow' as const, subject: null, agentId: null, reason: 'r', peopleVouching: 2, people: [person(ADMIN_WALLET), person(OTHER)], peopleYouTrust: { count: 1, people: [person(ADMIN_WALLET.toLowerCase())], against: 0 } }
    const labelled = await withGateLabels(answer, async () => null) as unknown as { decision: string; reason: string; peopleVouching: number; people: Array<Record<string, unknown>>; peopleYouTrust: { count: number; people: Array<Record<string, unknown>> } }
    expect(labelled.people.map((p) => p.buildsAgentScore)).toEqual([true, false])
    expect(labelled.peopleYouTrust.people.map((p) => p.buildsAgentScore)).toEqual([true])
    for (const p of labelled.people) expect(Object.keys(p)).toEqual([...Object.keys(person('')), 'first100', 'buildsAgentScore'])
    for (const k of ['decision', 'reason', 'peopleVouching'] as const) expect(labelled[k]).toBe(answer[k])
    expect(labelled.peopleYouTrust.count).toBe(1)
    // Every older key of an entry keeps its value.
    labelled.people.forEach((p, i) => { for (const [k, v] of Object.entries(answer.people[i])) expect(p[k]).toBe(v) })
  })
  it('is in the list of the answer\'s fields and in its schema', () => {
    const people = GATE_ANSWER_FIELDS.find((f) => f.name === 'people')!
    expect(people.type).toMatch(/first100, buildsAgentScore \}\]$/)
    expect(people.meaning).toContain('`buildsAgentScore`: true for the wallet that owns AgentScore, false for any other')
    expect(people.meaning).toContain('counts as one person like any other')
    expect(JSON.stringify(people.schema)).toContain('"buildsAgentScore":{"type":"boolean"}')
  })
})

describe('it changes no count', () => {
  const WEI = 10n ** 18n
  const CRYPTO = '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42'
  const W = (i: number) => `0x${String(i).padStart(40, '0')}`
  /** Three people for and two against; `one` is the wallet in question, on the side given. */
  const tierWith = (one: string, side: 'trust' | 'against') => {
    const pos = (wallet: string) => ({ wallet, shares: WEI / 20n, putInWei: WEI / 20n, since: 0 })
    const raw: RawAttestation[] = [{
      tripleId: 't', agentId: '0xagent', agentName: 'A', domainTermId: CRYPTO,
      supportPositions: [pos(W(1)), pos(W(2)), ...(side === 'trust' ? [pos(one)] : [pos(W(3))])],
      opposePositions: [pos(W(8)), ...(side === 'against' ? [pos(one)] : [pos(W(9))])],
    }]
    const entries = aggregateAttestations(raw)
    return { tier: calculateAgentTier(summarizeAttesters(entries), summarizeAgainst(entries)), people: summarizeAttesters(entries).length, against: summarizeAgainst(entries).length }
  }
  it('the builder is one person like any other: the tier and both counts are the same with any other wallet in its place', () => {
    for (const side of ['trust', 'against'] as const) {
      const builder = tierWith(ADMIN_WALLET, side)
      const anyone = tierWith(W(77), side)
      expect(builder).toEqual(anyone)
      expect(builder.people).toBe(3)
      expect(builder.against).toBe(2)
    }
  })
})

describe('no rule reads the label', () => {
  function resolve(from: string, spec: string): string | null {
    const base = spec.startsWith('@/') ? path.join(SRC, spec.slice(2)) : spec.startsWith('.') ? path.join(path.dirname(from), spec) : null
    if (!base) return null
    for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) if (existsSync(base + ext) && /\.(ts|tsx)$/.test(base + ext)) return base + ext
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
      for (const m of [...code.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]/g), ...code.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)]) {
        const r = resolve(f, m[1])
        if (r) todo.push(r)
      }
    }
    return new Set([...seen].map((f) => path.relative(SRC, f)))
  }
  const LABEL = ['lib/builder-wallet.ts', 'components/people/BuilderMark.tsx']
  // What counts, decides, orders or weighs (the list of first-100-never-counts.test.ts).
  const RULES = [
    'lib/agent-tier.ts', 'lib/agent-profile.ts', 'lib/trust-gate.ts', 'lib/gate-any-id.ts', 'lib/attestation-reader.ts', 'lib/people-headline.ts', 'lib/people-block.ts',
    'lib/agent-list.ts', 'lib/agent-list-sort.ts', 'lib/item-tiles.ts', 'lib/north-star.ts', 'lib/public-record.ts', 'lib/evaluator-score.ts', 'lib/api-data.ts', 'lib/first-100.ts',
    'app/api/v1/stats/route.ts',
  ]
  for (const rule of RULES) {
    it(`${rule} never reaches it, and never names the builder's wallet`, () => {
      const reached = reach(rule)
      expect(reached.size).toBeGreaterThan(0)
      expect(LABEL.filter((m) => reached.has(m))).toEqual([])
      expect(readFileSync(path.join(SRC, rule), 'utf8')).not.toMatch(/buildsAgentScore|ADMIN_WALLET|isAdminWallet|6740006/i)
    })
  }
  it('the gate decides before the label is added: the labels file adds it to a finished answer', () => {
    expect(reach('lib/gate-labels.ts').has('lib/builder-wallet.ts')).toBe(true) // the walker finds an import it should
  })
})
