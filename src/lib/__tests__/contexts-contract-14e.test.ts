/**
 * Etap 14e — four trust contexts were added (design, payment, infrastructure, automation), and
 * nothing that counts changed: the tier, the people order, the counting rules, and every field the
 * gate answered before.
 *
 * `fixtures/contexts-before-etap14e.json` was written by THIS test on the code before Etap 14e
 * (`WRITE_14E_GOLDEN=1`, commit f6402e5, when the registry held eight): the same statements, the
 * same clock. The test walks every leaf of it and compares today's value at the same path. Nothing
 * in the file is typed by hand. An answer may have gained keys; it may not have lost or changed one.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { decideTrustGate, parseGatePolicy, GATE_AREAS, type GatePolicy, type GateSubject } from '../trust-gate'
import { aggregateAttestations, type RawAttestation } from '../attestation-reader'
import { agentTierOf, summarizeAttesters, summarizeAgainst, countedAttesters } from '../agent-profile'
import { calculateAgentTier } from '../agent-tier'
import { peopleFieldsOf, sortByPeople } from '../people-headline'
import { CANONICAL_DOMAINS_REGISTRY, FORMER_CONTEXT_ATOMS } from '../canonical-domains'

const GOLDEN = join(__dirname, 'fixtures', 'contexts-before-etap14e.json')
const NOW = Date.UTC(2026, 11, 15, 12, 0)
const DAY = 24 * 60 * 60 * 1000
const META = { dataAgeSeconds: 7, dataReadAt: new Date(NOW - 7000).toISOString() }
const E16 = 10n ** 16n
const W = (i: number) => `0x${i.toString(16).padStart(40, '0')}`

/** The eight, as they were: the ids are typed here so a changed registry cannot hide behind itself. */
const EIGHT: ReadonlyArray<readonly [string, string]> = [
  ['Crypto / Onchain', '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42'],
  ['AI / Coding', '0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226'],
  ['Knowledge / Productivity', '0x8a0e3710014141458ee303a6cc504704ee3da370450d7f5cd5a898186a2f66e4'],
  ['Social', '0x9c7db27885e2e35f9a2f674943f61b02f321ea22d91dd48dea6d82647f884a91'],
  ['Entertainment', '0x4e0095d1e2ecfcdccc5abe6e562c513924fb5cddc35c5974ea45327c842618e6'],
  ['Agriculture', '0x19c043b6065719f719ceb67cbbb6989d41d69ba81c3c5cc43327ed7a4a135c0e'],
  ['Energy', '0xbfac4ea93d9ffa5126ee9a13d97e5fad326a8aeeec33c95d6f93e311b8818968'],
  ['Safety / Identity', '0xa4f404dee0ff69863e6782150aecf688dc6337659da87a3fa0ff0b3ff5214eaf'],
]
/** The four added in Etap 14e: [display name, on-chain label, atom id on both networks]. */
const FOUR: ReadonlyArray<readonly [string, string, string]> = [
  ['Design / Creative', 'design', '0x1392c1e72e3408bd41c4d2b670e4ac4371ca30c1b92b43b15d8b25a6954cb066'],
  ['Payments / Commerce', 'payment', '0xdf8da6c901961b14f138e608273e9e2bd3556b8cc8dd26b93002eef1f0a62b21'],
  ['Infrastructure / Data', 'infrastructure', '0x9e08c80d8ffa7aea2106af03322b54e621446749edc5789102bee4060e333885'],
  ['Automation / Browser', 'automation', '0x39e20dc1a2c652c61c6038fa4c27eb04468c3e787dabd3d9944e01412b8a0564'],
]
const termOfEight = (label: string) => EIGHT.find(([l]) => l === label)![1]

type Pos = [wallet: string, daysAgo: number | null, wei?: bigint]
const positions = (list: Pos[]) => list.map(([wallet, daysAgo, wei = 4n * E16]) => ({ wallet, shares: wei, putInWei: wei, since: daysAgo === null ? null : NOW - daysAgo * DAY }))
const raw = (agent: string, termId: string, trust: Pos[], against: Pos[] = []): RawAttestation => ({
  tripleId: `t-${agent}-${termId.slice(0, 10)}`, agentId: agent, agentName: agent, domainTermId: termId,
  supportPositions: positions(trust), opposePositions: positions(against),
})

/** Statements on the eight only: what existed before Etap 14e. */
const SCENARIOS: Record<string, RawAttestation[]> = {
  verified: [raw('verified', termOfEight('AI / Coding'), [[W(1), 30], [W(2), 30], [W(3), 12]]), raw('verified', termOfEight('Social'), [[W(1), 20]])],
  established: [raw('established', termOfEight('Crypto / Onchain'), [[W(4), 40, 3n * E16]]), raw('established', termOfEight('Knowledge / Productivity'), [[W(5), 9, 3n * E16]])],
  pending: [raw('pending', termOfEight('AI / Coding'), [[W(6), 2], [W(7), null]])],
  disputed: [raw('disputed', termOfEight('Crypto / Onchain'), [[W(8), 30]], [[W(9), 30], [W(10), 30]])],
  mixed: [raw('mixed', termOfEight('Energy'), [[W(11), 30], [W(12), 30], [W(13), 30]], [[W(14), 30]])],
  dust: [raw('dust', termOfEight('Agriculture'), [[W(15), 30, E16 / 2n]])],
}
const POLICIES: Record<string, Parameters<typeof parseGatePolicy>[0]> = {
  default: {},
  verified: { minTier: 'verified' },
  onePerson: { minPeople: 1 },
  twoInCoding: { minPeople: 2, area: 'AI / Coding' },
  areaWithoutCase: { minPeople: 1, area: 'crypto / onchain' },
  noAge: { minPeople: 1, minAgeDays: 0 },
  nobodyAgainst: { minPeople: 1, maxPeopleAgainst: 0 },
  circle: { minPeopleITrust: 1, trustedWallets: [W(1), W(8), W(9)] },
}

/** JSON with bigints as decimal strings (a tier result carries wei). */
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? `${x}n` : x)))

function today() {
  const out: Record<string, unknown> = {}
  for (const [name, rows] of Object.entries(SCENARIOS)) {
    const entries = aggregateAttestations(rows)
    const subject: GateSubject = { status: 'found', attested: entries }
    const gate: Record<string, unknown> = {}
    for (const [p, input] of Object.entries(POLICIES)) {
      const parsed = parseGatePolicy(input)
      if (!parsed.ok) throw new Error(parsed.error)
      gate[p] = decideTrustGate(subject, parsed.policy as GatePolicy, META, NOW, {
        about: { kind: 'agent', name, address: null, atom: true }, id: `0x${'ab'.repeat(32)}`, trustedWallets: parsed.trustedWallets,
      })
    }
    const tier = agentTierOf(entries, NOW)
    out[name] = {
      entries: entries.map((e) => ({ domain: e.domain.label, termId: e.domain.termId })),
      tier,
      people: peopleFieldsOf(tier),
      counted: countedAttesters(summarizeAttesters(entries, NOW)).map((a) => a.wallet),
      countedAgainst: countedAttesters(summarizeAgainst(entries, NOW)).map((a) => a.wallet),
      gate,
    }
  }
  const rows = Object.keys(SCENARIOS).map((name) => ({ name, ...peopleFieldsOf(agentTierOf(aggregateAttestations(SCENARIOS[name]), NOW)) }))
  return plain({
    registry: CANONICAL_DOMAINS_REGISTRY.slice(0, 8).map((d) => ({ label: d.label, termId: d.termId, payload: d.payload })),
    gateAreas: GATE_AREAS.slice(0, 8),
    scenarios: out,
    peopleOrder: sortByPeople(rows).map((r) => r.name),
  })
}

/** Every leaf of `before` is at the same path in `now`, with the same value. Returns the paths that differ. */
function changedLeaves(before: unknown, now: unknown, path = '$'): string[] {
  if (before === null || typeof before !== 'object') return Object.is(before, now) ? [] : [`${path}: ${JSON.stringify(before)} → ${JSON.stringify(now)}`]
  if (Array.isArray(before)) {
    if (!Array.isArray(now) || now.length !== before.length) return [`${path}: an array of ${before.length} → ${Array.isArray(now) ? `one of ${now.length}` : typeof now}`]
    return before.flatMap((v, i) => changedLeaves(v, now[i], `${path}[${i}]`))
  }
  if (now === null || typeof now !== 'object') return [`${path}: an object → ${JSON.stringify(now)}`]
  return Object.entries(before as Record<string, unknown>).flatMap(([k, v]) => changedLeaves(v, (now as Record<string, unknown>)[k], `${path}.${k}`))
}

describe('Etap 14e: what counted before counts the same', () => {
  it('every leaf recorded before Etap 14e has the same value today', () => {
    const now = today()
    if (process.env.WRITE_14E_GOLDEN === '1') writeFileSync(GOLDEN, `${JSON.stringify(now, null, 2)}\n`)
    const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
    expect(changedLeaves(before, now)).toEqual([])
  })

  it('the golden file is not empty: it holds decisions of every kind, both tiers, Disputed and the order', () => {
    const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
    const decisions = new Set<string>()
    const tiers = new Set<string>()
    for (const s of Object.values(before.scenarios) as Array<{ tier: { tier: string; disputed: boolean }; gate: Record<string, { decision: string }> }>) {
      tiers.add(s.tier.disputed ? 'disputed' : s.tier.tier)
      for (const g of Object.values(s.gate)) decisions.add(g.decision)
    }
    expect([...decisions].sort()).toEqual(['allow', 'deny'])
    expect([...tiers].sort()).toEqual(['disputed', 'trusted', 'unverified', 'verified'])
    expect(before.peopleOrder).toHaveLength(Object.keys(SCENARIOS).length)
    expect(before.registry).toHaveLength(8)
  })
})

describe('Etap 14e: the registry', () => {
  it('the eight are the first eight, in their order, with their ids and labels', () => {
    expect(CANONICAL_DOMAINS_REGISTRY.slice(0, 8).map((d) => [d.label, d.termId])).toEqual(EIGHT)
    for (const d of CANONICAL_DOMAINS_REGISTRY.slice(0, 8)) expect(d.onChainLabel, d.label).toBe(d.label)
  })
  it('the four added, as they were in Etap 14e, are the plain words that remain their former names (Etap 14l)', () => {
    expect(CANONICAL_DOMAINS_REGISTRY.slice(8).map((d) => d.label)).toEqual(FOUR.map(([label]) => label))
    expect(CANONICAL_DOMAINS_REGISTRY.slice(8).map((d) => d.formerNames)).toEqual(FOUR.map(([, word]) => [word]))
    expect(FORMER_CONTEXT_ATOMS.map((f) => [f.now, f.word, f.termId])).toEqual(FOUR)
  })
})

describe('Etap 14e: a new context counts people exactly as an old one', () => {
  const three: Pos[] = [[W(1), 30], [W(2), 30], [W(3), 12]]
  const tierIn = (termId: string) => plain(agentTierOf(aggregateAttestations([raw('x', termId, three)]), NOW))
  /** The four as the registry names them today (their documents since Etap 14l). */
  const NEW_FOUR = CANONICAL_DOMAINS_REGISTRY.slice(8).map((d) => d.termId)

  it('three people in Design / Creative make the tier three people in AI / Coding make', () => {
    const old = tierIn(termOfEight('AI / Coding'))
    for (const termId of NEW_FOUR) expect(tierIn(termId)).toEqual(old)
    expect((old as { tier: string }).tier).toBe('verified')
  })
  it('one person in an old context and in a new one is one person', () => {
    const entries = aggregateAttestations([raw('x', termOfEight('AI / Coding'), [[W(1), 30]]), raw('x', NEW_FOUR[2], [[W(1), 30]])])
    expect(countedAttesters(summarizeAttesters(entries, NOW))).toHaveLength(1)
    expect(agentTierOf(entries, NOW).tier).toBe('unverified')
  })
  it('people spread over three new contexts are counted once each: the tier does not ask where', () => {
    const entries = aggregateAttestations([raw('x', NEW_FOUR[0], [[W(1), 30]]), raw('x', NEW_FOUR[1], [[W(2), 30]]), raw('x', NEW_FOUR[3], [[W(3), 30]])])
    const tier = calculateAgentTier(summarizeAttesters(entries, NOW), summarizeAgainst(entries, NOW))
    expect(tier.tier).toBe('verified')
    expect(tier.attesters).toBe(3)
  })
  it('the tier rule and the people order do not read the registry', () => {
    for (const file of ['agent-tier.ts', 'trust-age.ts', 'people-headline.ts']) {
      const src = readFileSync(join(__dirname, '..', file), 'utf8')
      expect(src, file).not.toMatch(/canonical-domains|trust-contexts/)
    }
  })
})
