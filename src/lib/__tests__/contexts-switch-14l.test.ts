/**
 * Etap 14l, Part B — the four contexts of Etap 14e moved from their plain-word atoms (design, payment,
 * infrastructure, automation) to their documents. An old request still gets the same decision.
 *
 * `fixtures/contexts-before-etap14l.json` was written by THIS test on the code before the switch
 * (`WRITE_14L_GOLDEN=1`, on merge commit d96d9b8, when the registry named the plain words): the
 * same requests, the same people, the same clock. People are put on whichever atom the registry
 * names for the context (`contextByName(...).termId`), so a statement made in a context is a
 * statement in that context before and after. The test walks every leaf of the file and compares
 * today's value at the same path. Nothing in it is typed by hand.
 *
 * Only `areaLabels` was meant to change, and only for the four: it now reports the new atoms. It is
 * recorded beside the decisions, not inside them, and compared on its own below.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { decideTrustGate, parseGatePolicy, gateAreaLabels, GATE_AREAS, type GatePolicy } from '../trust-gate'
import { aggregateAttestations, type RawAttestation } from '../attestation-reader'
import { agentTierOf } from '../agent-profile'
import { peopleFieldsOf } from '../people-headline'
import { contextByName, contextBySlug } from '../trust-contexts'

const GOLDEN = join(__dirname, 'fixtures', 'contexts-before-etap14l.json')
const NOW = Date.UTC(2026, 11, 20, 12, 0)
const DAY = 24 * 60 * 60 * 1000
const META = { dataAgeSeconds: 7, dataReadAt: new Date(NOW - 7000).toISOString() }
const E16 = 10n ** 16n
const W = (i: number) => `0x${i.toString(16).padStart(40, '0')}`
const ID = `0x${'cd'.repeat(32)}`

/** The four, by the plain word a request has always been able to send. */
const WORDS = ['design', 'payment', 'infrastructure', 'automation'] as const
const termOf = (name: string) => {
  const c = contextByName(name)
  if (!c) throw new Error(`no context ${name}`)
  return c.termId
}

type Pos = [wallet: string, daysAgo: number | null, wei?: bigint]
const positions = (list: Pos[]) => list.map(([wallet, daysAgo, wei = 4n * E16]) => ({ wallet, shares: wei, putInWei: wei, since: daysAgo === null ? null : NOW - daysAgo * DAY }))
const raw = (context: string, trust: Pos[], against: Pos[] = []): RawAttestation => ({
  tripleId: `t-${context}`, agentId: ID, agentName: 'x', domainTermId: termOf(context),
  supportPositions: positions(trust), opposePositions: positions(against),
})

/** People in the four, alone and beside one of the first eight. */
const SCENARIOS: Record<string, RawAttestation[]> = {
  designThree: [raw('design', [[W(1), 30], [W(2), 30], [W(3), 12]])],
  paymentTwo: [raw('payment', [[W(4), 30], [W(5), 9]])],
  paymentPending: [raw('payment', [[W(6), 2]])],
  infraDisputed: [raw('infrastructure', [[W(7), 30]], [[W(8), 30], [W(9), 30]])],
  automationAndCoding: [raw('automation', [[W(10), 30]]), raw('AI / Coding', [[W(11), 30]], [[W(12), 30]])],
  nobodyInTheFour: [raw('AI / Coding', [[W(13), 30], [W(14), 30]])],
}

/** The requests an agent could send before the switch: each of the four by its plain word, by its shown name, in other letter cases. */
const POLICIES: Record<string, Record<string, unknown>> = {
  default: {},
  verified: { minTier: 'verified' },
  onePerson: { minPeople: 1 },
  nobodyAgainst: { minPeople: 1, maxPeopleAgainst: 0 },
  circle: { minPeopleITrust: 1, trustedWallets: [W(1), W(4), W(8)] },
  ...Object.fromEntries(WORDS.flatMap((w) => [
    [`${w}:word`, { minPeople: 1, area: w }],
    [`${w}:WORD`, { minPeople: 2, area: w.toUpperCase() }],
    [`${w}:shown`, { minPeople: 1, area: contextByName(w)!.label }],
    [`${w}:noAge`, { minPeople: 1, area: ` ${w} `, minAgeDays: 0 }],
  ])),
}

const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? `${x}n` : x)))

function today() {
  const scenarios: Record<string, unknown> = {}
  const labels: Record<string, unknown> = {}
  for (const [name, rows] of Object.entries(SCENARIOS)) {
    const entries = aggregateAttestations(rows)
    const gate: Record<string, unknown> = {}
    for (const [p, input] of Object.entries(POLICIES)) {
      const parsed = parseGatePolicy(input)
      if (!parsed.ok) throw new Error(parsed.error)
      const d = decideTrustGate({ status: 'found', attested: entries }, parsed.policy as GatePolicy, META, NOW, {
        about: { kind: 'item', name, address: `github.com/acme/${name}`, atom: true }, id: ID, trustedWallets: parsed.trustedWallets,
      })
      gate[p] = d
      labels[`${name}/${p}`] = gateAreaLabels(d).map((l) => l.area)
    }
    const tier = agentTierOf(entries, NOW)
    scenarios[name] = { entries: entries.map((e) => e.domain.label), tier, people: peopleFieldsOf(tier), gate }
  }
  return plain({
    gateAreas: GATE_AREAS,
    slugs: Object.fromEntries(WORDS.map((w) => [w, contextBySlug(w)?.label ?? null])),
    scenarios,
    areaLabelsAreas: labels,
  })
}

function changedLeaves(before: unknown, now: unknown, path = '$'): string[] {
  if (before === null || typeof before !== 'object') return Object.is(before, now) ? [] : [`${path}: ${JSON.stringify(before)} → ${JSON.stringify(now)}`]
  if (Array.isArray(before)) {
    if (!Array.isArray(now) || now.length !== before.length) return [`${path}: an array of ${before.length} → ${Array.isArray(now) ? `one of ${now.length}` : typeof now}`]
    return before.flatMap((v, i) => changedLeaves(v, now[i], `${path}[${i}]`))
  }
  if (now === null || typeof now !== 'object') return [`${path}: an object → ${JSON.stringify(now)}`]
  return Object.entries(before as Record<string, unknown>).flatMap(([k, v]) => changedLeaves(v, (now as Record<string, unknown>)[k], `${path}.${k}`))
}

describe('Etap 14l: an old request still gets the same decision', () => {
  it('every leaf recorded before the switch has the same value today', () => {
    const now = today()
    if (process.env.WRITE_14L_GOLDEN === '1') writeFileSync(GOLDEN, `${JSON.stringify(now, null, 2)}\n`)
    const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
    expect(changedLeaves(before, now)).toEqual([])
  })
  it('the golden file holds both decisions, every tier, Disputed, and a request by each word of the four', () => {
    const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
    const decisions = new Set<string>()
    const tiers = new Set<string>()
    for (const s of Object.values(before.scenarios) as Array<{ tier: { tier: string; disputed: boolean }; gate: Record<string, { decision: string }> }>) {
      tiers.add(s.tier.disputed ? 'disputed' : s.tier.tier)
      for (const g of Object.values(s.gate)) decisions.add(g.decision)
    }
    expect([...decisions].sort()).toEqual(['allow', 'deny'])
    expect([...tiers].sort()).toEqual(['disputed', 'trusted', 'unverified', 'verified'])
    for (const w of WORDS) expect(Object.keys(before.scenarios.designThree.gate)).toContain(`${w}:word`)
    expect(before.slugs).toEqual({ design: 'Design / Creative', payment: 'Payments / Commerce', infrastructure: 'Infrastructure / Data', automation: 'Automation / Browser' })
  })
})
