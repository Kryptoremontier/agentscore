/**
 * Etap 13 — the gate's answer has people in it, and the policy is still the caller's:
 * `summary`, `signal`, `people[]`, `sayUrl`; the caller's own circle (`trustedWallets`,
 * `minPeopleITrust` → `peopleYouTrust`); how old a position must be (`minAgeDays`).
 * The count is people, never money; the tier keeps its own rule; nothing about a price is said.
 */
import { describe, it, expect } from 'vitest'
import {
  decideTrustGate, parseGatePolicy, gateAgeDays, statedPolicy, nothingGateAnswer, unknownGateAnswer,
  DEFAULT_GATE_POLICY, GATE_NOBODY, GATE_PEOPLE_MAX, GATE_SIGNALS, GATE_SIGNALS_RESERVED, GATE_TRUSTED_WALLETS_MAX,
  type GateAbout, type GateContext, type GatePolicy, type GateSubject,
} from '../trust-gate'
import { aggregateAttestations, type RawAttestation } from '../attestation-reader'
import { summarizeAttesters, countedAttesters } from '../agent-profile'
import { calculateAgentTier } from '../agent-tier'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { SITE_URL } from '../site'

const NOW = Date.UTC(2026, 11, 8, 12, 0)
const DAY = 24 * 60 * 60 * 1000
const META = { dataAgeSeconds: 7, dataReadAt: new Date(NOW - 7000).toISOString() }
const termOf = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!.termId
const W = (i: number) => `0x${i.toString(16).padStart(40, '0')}`
const E16 = 10n ** 16n // 0.01 tTRUST: exactly the dust floor's deposit

type Pos = [wallet: string, daysAgo: number | null, wei?: bigint]
const raw = (area: string, positions: Pos[]): RawAttestation => ({
  tripleId: `t-${area}`, agentId: 'x', agentName: 'x', domainTermId: termOf(area),
  supportPositions: positions.map(([wallet, daysAgo, wei = 4n * E16]) => ({ wallet, shares: wei, putInWei: wei, since: daysAgo === null ? null : NOW - daysAgo * DAY })),
  opposePositions: [],
})
const found = (...r: RawAttestation[]): GateSubject => ({ status: 'found', attested: aggregateAttestations(r) })

const ITEM: GateAbout = { kind: 'item', name: 'github.com/intuition-box/ARP', address: 'github.com/intuition-box/ARP', atom: true }
const AGENT: GateAbout = { kind: 'agent', name: 'Luda', address: null, atom: true }
const ID = `0x${'6c'.repeat(32)}`
const gate = (s: GateSubject, p: GatePolicy = DEFAULT_GATE_POLICY, ctx: GateContext = { about: ITEM, id: ID }) => decideTrustGate(s, p, META, NOW, ctx)
const policyOf = (input: Parameters<typeof parseGatePolicy>[0]) => {
  const r = parseGatePolicy(input)
  if (!r.ok) throw new Error(r.error)
  return r
}

// Two people for 30 days, one for 2 days, in AI / Coding; one of the old ones also in Social.
const THREE = found(
  raw('AI / Coding', [[W(1), 30], [W(2), 30], [W(3), 2]]),
  raw('Social', [[W(1), 20]]),
)

describe('signal — what people have said, apart from the policy', () => {
  it('the three values from before Etap 11 first, then the four it added; nothing is reserved any more', () => {
    expect(GATE_SIGNALS).toEqual(['trusted', 'none', 'unknown', 'pending', 'mixed', 'against', 'disputed'])
    expect(GATE_SIGNALS_RESERVED).toEqual([])
  })
  it('trusted: somebody who trusts it counts; pending (Etap 11): people are there and nobody counts yet — never trusted', () => {
    expect(gate(THREE)).toMatchObject({ signal: 'trusted' })
    const young = gate(found(raw('AI / Coding', [[W(3), 2]])))
    expect(young).toMatchObject({ decision: 'deny', signal: 'pending', peopleVouching: 0, peoplePending: 1 })
  })
  it('none: nobody, or only dust — and for an item that is a plain no, never a warning', () => {
    const nobody = gate({ status: 'found', attested: [] })
    expect(nobody).toMatchObject({ decision: 'deny', signal: 'none', reason: GATE_NOBODY, summary: GATE_NOBODY, people: [], peopleVouching: 0 })
    expect(GATE_NOBODY).toBe('Nobody has said anything about this yet.')
    expect(`${nobody.reason} ${nobody.summary}`).not.toMatch(/warn|risk|danger|unsafe|suspicious|caution/i)
    expect(gate(found(raw('Social', [[W(9), 30, E16 / 2n]])))).toMatchObject({ signal: 'none', people: [] }) // dust is not a person
  })
  it('an item with no atom is the same answer, under every policy', () => {
    const noAtom: GateContext = { about: { ...ITEM, atom: false }, id: null }
    for (const p of [DEFAULT_GATE_POLICY, { minTier: 'verified' }, { minPeople: 1 }, { minPeople: 1, area: 'Social' }, { minPeopleITrust: 1 }] as GatePolicy[]) {
      const d = gate({ status: 'found', attested: [] }, p, noAtom)
      expect(d).toMatchObject({ decision: 'deny', signal: 'none', reason: GATE_NOBODY, tier: 'unverified', subject: { kind: 'item', atom: false } })
      expect(d.sayUrl).toMatch(/\/check\?q=github\.com\/intuition-box\/ARP(&for=social)?$/) // where the first person says it
    }
  })
  it('unknown: a failed read — nobody named, nothing claimed, never a yes', () => {
    for (const s of [{ status: 'unread' }, { status: 'found', attested: null }] as GateSubject[]) {
      expect(gate(s)).toMatchObject({ decision: 'unknown', signal: 'unknown', people: [], peopleMore: 0, peopleVouching: null, peopleYouTrust: null, sayUrl: null })
    }
    expect(unknownGateAnswer('x', DEFAULT_GATE_POLICY, META)).toMatchObject({ decision: 'unknown', signal: 'unknown' })
    expect(nothingGateAnswer('GitHub has nothing at x.', DEFAULT_GATE_POLICY, META)).toMatchObject({ decision: 'deny', signal: 'none', summary: 'GitHub has nothing at x.' })
  })
})

describe('summary — one plain sentence about the people', () => {
  it('who counts, for what, and when the next one will', () => {
    expect(gate(found(raw('AI / Coding', [[W(1), 30], [W(2), 30], [W(3), 1]]))).summary)
      .toBe('2 people trust it for AI / Coding; 1 more counts from Dec 14.')
    expect(gate(THREE).summary).toBe('2 people trust it for 2 trust contexts; 1 more counts from Dec 13.')
    expect(gate(found(raw('Social', [[W(1), 8]]))).summary).toBe('1 person trusts it for Social.')
  })
  it('nobody counts yet', () => {
    expect(gate(found(raw('AI / Coding', [[W(3), 0]]))).summary).toBe('1 person trusts it for AI / Coding and does not count yet: they count from Dec 15.')
    expect(gate(found(raw('AI / Coding', [[W(3), null]]))).summary).toBe('1 person trusts it for AI / Coding and does not count yet.') // start unread: no date
  })
  it('under a policy for one trust context it speaks of that context', () => {
    expect(gate(THREE, { minPeople: 1, area: 'Social' }).summary).toBe('1 person trusts it for Social.')
    expect(gate(THREE, { minPeople: 1, area: 'Crypto / Onchain' }).summary).toBe('Nobody trusts it for Crypto / Onchain yet; 3 people trust it for another trust context.')
  })
  it('never the decision, a tier or an amount', () => {
    for (const p of [DEFAULT_GATE_POLICY, { minPeople: 5 }, { minPeople: 1 }] as GatePolicy[]) {
      expect(gate(THREE, p).summary).not.toMatch(/allow|deny|tTRUST|Established|Verified|Unverified|\d\.\d/)
    }
  })
})

describe('people[] — who, for what, since when, and whether they count', () => {
  it('one entry per person and trust context: wallet, side, context, since, counts, countsFrom', () => {
    const d = gate(THREE)
    expect(d.people.map((p) => [p.wallet, p.context, p.counts])).toEqual([
      [W(1), 'AI / Coding', true], [W(2), 'AI / Coding', true], [W(1), 'Social', true], [W(3), 'AI / Coding', false],
    ])
    expect(d.people[0]).toEqual({ name: null, wallet: W(1), side: 'trust', context: 'AI / Coding', since: new Date(NOW - 30 * DAY).toISOString(), counts: true, countsFrom: null })
    expect(d.people[3]).toMatchObject({ since: new Date(NOW - 2 * DAY).toISOString(), counts: false, countsFrom: new Date(NOW + 5 * DAY).toISOString() })
    expect(d.peopleMore).toBe(0)
  })
  it('at most ten, those who count first; the rest are a number', () => {
    const many = found(raw('AI / Coding', [...Array.from({ length: 12 }, (_, i): Pos => [W(i + 1), 1]), [W(99), 40]]))
    const d = gate(many)
    expect(d.people).toHaveLength(GATE_PEOPLE_MAX)
    expect(d.people[0]).toMatchObject({ wallet: W(99), counts: true })
    expect(d.peopleMore).toBe(3)
    expect(d).toMatchObject({ peopleVouching: 1, peoplePending: 12 })
  })
  it('a policy for one trust context lists that context only', () => {
    expect(gate(THREE, { minPeople: 1, area: 'Social' }).people.map((p) => p.context)).toEqual(['Social'])
  })
  it('names come from the lookup (ENS), and a wallet without one is itself', () => {
    const d = gate(THREE, DEFAULT_GATE_POLICY, { about: ITEM, id: ID, names: { [W(1)]: 'ada.eth', [W(2)]: null } })
    expect(d.people.map((p) => p.name)).toEqual(['ada.eth', null, 'ada.eth', null])
  })
  it('a sold-out wallet and a dust amount are not listed', () => {
    const d = gate(found(raw('AI / Coding', [[W(1), 30], [W(2), 30, 0n], [W(3), 30, E16 / 2n]])))
    expect(d.people.map((p) => p.wallet)).toEqual([W(1)])
  })
})

describe('sayUrl — where a human says it under their own name', () => {
  it('an item: /check by its address; an agent: its card; the policy\'s trust context when it names one', () => {
    expect(gate(THREE).sayUrl).toBe(`${SITE_URL}/check?q=github.com/intuition-box/ARP`)
    expect(gate(THREE, { minPeople: 1, area: 'AI / Coding' }).sayUrl).toBe(`${SITE_URL}/check?q=github.com/intuition-box/ARP&for=ai-coding`)
    expect(gate(THREE, DEFAULT_GATE_POLICY, { about: AGENT, id: ID }).sayUrl).toBe(`${SITE_URL}/check/${ID}`)
    expect(gate(THREE, { minPeople: 1, area: 'Social' }, { about: AGENT, id: ID }).sayUrl).toBe(`${SITE_URL}/check/${ID}?for=social`)
  })
  it('an MCP server URL with its own query stays one parameter', () => {
    const mcp: GateAbout = { kind: 'item', name: 'mcp.example.com/sse?key=a&b=1', address: 'mcp.example.com/sse?key=a&b=1', atom: false }
    const url = gate({ status: 'found', attested: [] }, DEFAULT_GATE_POLICY, { about: mcp, id: null }).sayUrl!
    expect(url).toBe(`${SITE_URL}/check?q=mcp.example.com/sse%3Fkey%3Da%26b%3D1`)
    expect(new URL(url).searchParams.get('q')).toBe('mcp.example.com/sse?key=a&b=1')
  })
  it('nothing named → no link', () => {
    expect(gate({ status: 'not-found' }).sayUrl).toBeNull()
    expect(gate(THREE, DEFAULT_GATE_POLICY, {}).sayUrl).toBeNull()
  })
})

describe('the people I trust — the caller\'s circle, no new on-chain shape', () => {
  const circle = (ws: string[]) => ({ about: ITEM, id: ID, trustedWallets: ws.map((w) => w.toLowerCase()) })

  it('parse: a list, or one string with commas; lowercased, de-duplicated; the answer says how many were named', () => {
    const upper = `0x${'AB'.repeat(20)}`
    const r = policyOf({ minPeopleITrust: '2', trustedWallets: `${W(1)}, ${upper},${W(1)}` })
    expect(r.policy).toEqual({ minPeopleITrust: 2 })
    expect(r.trustedWallets).toEqual([W(1), upper.toLowerCase()])
    expect(policyOf({ minPeopleITrust: 1, trustedWallets: [W(1), W(2)] }).trustedWallets).toEqual([W(1), W(2)])
    expect(statedPolicy(r.policy, r.trustedWallets)).toEqual({ minPeopleITrust: 2, minAgeDays: 7, trustedWallets: 2 })
  })
  it('an invalid address is refused input — never dropped, never a silent deny', () => {
    for (const bad of ['0x123', 'vitalik.eth', `${W(1)},nope`, `0x${'g'.repeat(40)}`, [W(1), 7], `0x${'1'.repeat(64)}`]) {
      const r = parseGatePolicy({ minPeopleITrust: 1, trustedWallets: bad })
      expect(r.ok, String(bad)).toBe(false)
      if (!r.ok) expect(r.error).toMatch(/is not a wallet address/)
    }
    const tooMany = parseGatePolicy({ minPeople: 1, trustedWallets: Array.from({ length: GATE_TRUSTED_WALLETS_MAX + 1 }, (_, i) => W(i + 1)) })
    expect(!tooMany.ok && tooMany.error).toMatch(/at most 200 wallet addresses \(201 given\)/)
    expect(policyOf({ minPeople: 1, trustedWallets: Array.from({ length: GATE_TRUSTED_WALLETS_MAX }, (_, i) => W(i + 1)) }).trustedWallets).toHaveLength(200)
  })
  it('minPeopleITrust needs the wallets; one policy at a time', () => {
    const none = parseGatePolicy({ minPeopleITrust: 1 })
    expect(!none.ok && none.error).toMatch(/minPeopleITrust needs trustedWallets/)
    const two = parseGatePolicy({ minPeople: 1, minPeopleITrust: 1, trustedWallets: [W(1)] })
    expect(!two.ok && two.error).toMatch(/one of minTier, minPeople or minPeopleITrust/)
    const zero = parseGatePolicy({ minPeopleITrust: 0, trustedWallets: [W(1)] })
    expect(!zero.ok && zero.error).toMatch(/minPeopleITrust must be a whole number, 1 or more/)
  })
  it('the decision counts only them, and the reason names how many', () => {
    const p: GatePolicy = { minPeopleITrust: 2, area: 'AI / Coding' }
    const yes = gate(THREE, p, circle([W(1), W(2).toUpperCase().replace('0X', '0x'), W(50)]))
    expect(yes).toMatchObject({ decision: 'allow', peopleYouTrust: { count: 2 }, peopleVouching: 2 })
    expect(yes.reason).toBe('2 of the people you trust say it worked for AI / Coding; your policy needs at least 2. A person counts once they have trusted it for 7 days.')
    expect(yes.peopleYouTrust!.people.map((x) => x.wallet)).toEqual([W(1), W(2)])
    expect(yes.policy).toEqual({ minPeopleITrust: 2, area: 'AI / Coding', minAgeDays: 7, trustedWallets: 3 })

    const no = gate(THREE, p, circle([W(1), W(3)]))
    expect(no).toMatchObject({ decision: 'deny', peopleYouTrust: { count: 1 } })
    expect(no.reason).toBe('1 of the people you trust says it worked for AI / Coding; your policy needs at least 2. 1 more of them does not count yet. A person counts once they have trusted it for 7 days.')

    const strangers = gate(THREE, { minPeopleITrust: 1 }, circle([W(50)]))
    expect(strangers).toMatchObject({ decision: 'deny', peopleYouTrust: { count: 0, people: [] }, peopleVouching: 2, signal: 'trusted' })
    expect(strangers.reason).toMatch(/^None of the people you trust has said it worked; your policy needs at least 1\./)
    expect(strangers.summary).toMatch(/None of the people you trust is among them\.$/)
  })
  it('with any other policy the circle is information: it never changes the decision', () => {
    const without = gate(THREE, { minPeople: 2 })
    const withCircle = gate(THREE, { minPeople: 2 }, circle([W(1)]))
    expect(withCircle.decision).toBe(without.decision)
    expect(withCircle.peopleVouching).toBe(without.peopleVouching)
    expect(withCircle.peopleYouTrust).toMatchObject({ count: 1 })
    expect(without.peopleYouTrust).toBeNull()
    expect(gate(THREE, DEFAULT_GATE_POLICY, circle([W(50)])).decision).toBe(gate(THREE).decision)
  })
  it('a wallet in two trust contexts is one person', () => {
    expect(gate(THREE, { minPeopleITrust: 2 }, circle([W(1)]))).toMatchObject({ decision: 'deny', peopleYouTrust: { count: 1 } })
  })
})

describe('position age is the caller\'s choice — with the people policies only', () => {
  it('parse: 0 and up, whole; refused with minTier (the tier keeps its own 7 days)', () => {
    expect(policyOf({ minPeople: 1, minAgeDays: '0' }).policy).toEqual({ minPeople: 1, minAgeDays: 0 })
    expect(policyOf({ minPeopleITrust: 1, trustedWallets: [W(1)], minAgeDays: 30 }).policy).toEqual({ minPeopleITrust: 1, minAgeDays: 30 })
    for (const [input, error] of [
      [{ minTier: 'trusted', minAgeDays: 0 }, /minAgeDays goes with minPeople or minPeopleITrust/],
      [{ minAgeDays: 3 }, /minAgeDays goes with minPeople or minPeopleITrust/],
      [{ minPeople: 1, minAgeDays: '-1' }, /whole number from 0 to 3650/],
      [{ minPeople: 1, minAgeDays: 1.5 }, /whole number from 0 to 3650/],
      [{ minPeople: 1, minAgeDays: 'week' }, /whole number from 0 to 3650/],
      [{ minPeople: 1, minAgeDays: 4000 }, /whole number from 0 to 3650/],
    ] as const) {
      const r = parseGatePolicy(input)
      expect(!r.ok && r.error, JSON.stringify(input)).toMatch(error)
    }
  })
  it('the default is 7: exactly today\'s count, for every fixture and every people policy', () => {
    const fixtures = [THREE, found(raw('AI / Coding', [[W(3), 6.99], [W(4), 7], [W(5), null]])), found(raw('Social', [[W(1), 0]])), { status: 'found', attested: [] } as GateSubject]
    for (const s of fixtures) {
      if (s.status !== 'found' || !s.attested) continue
      for (const area of [undefined, 'AI / Coding', 'Social']) {
        const entries = area ? s.attested.filter((e) => e.domain.label === area) : s.attested
        const summary = summarizeAttesters(entries, NOW)
        const today = countedAttesters(summary).length
        const pending = summary.filter((a) => !(a.countedStake > 0n) && (a.pending?.length ?? 0) > 0).length
        const implicit = gate(s, { minPeople: 1, ...(area ? { area } : {}) }, { about: AGENT, id: ID })
        const explicit = gate(s, { minPeople: 1, minAgeDays: 7, ...(area ? { area } : {}) }, { about: AGENT, id: ID })
        expect(implicit).toMatchObject({ peopleVouching: today, peoplePending: pending, policy: { minAgeDays: 7 } })
        expect({ ...explicit, policy: null }).toEqual({ ...implicit, policy: null })
      }
    }
    expect(gateAgeDays({ minPeople: 1 })).toBe(7)
    expect(gateAgeDays({ minTier: 'verified' })).toBe(7)
  })
  it('minAgeDays 0 counts the people who are still waiting — and says so', () => {
    const d = gate(THREE, { minPeople: 3, area: 'AI / Coding', minAgeDays: 0 })
    expect(d).toMatchObject({ decision: 'allow', peopleVouching: 3, peoplePending: 0, policy: { minPeople: 3, area: 'AI / Coding', minAgeDays: 0 } })
    expect(d.reason).toBe('3 people trust it for AI / Coding; your policy needs at least 3. Everyone counts from their first minute (minAgeDays 0), including 1 who has trusted it for less than 7 days.')
    expect(d.people.every((p) => p.counts && p.countsFrom === null)).toBe(true)
    expect(gate(THREE, { minPeople: 3, area: 'AI / Coding' })).toMatchObject({ decision: 'deny', peopleVouching: 2, peoplePending: 1 })
  })
  it('a longer age counts fewer, and the answer states it', () => {
    const d = gate(THREE, { minPeople: 1, area: 'Social', minAgeDays: 25 })
    expect(d).toMatchObject({ decision: 'deny', peopleVouching: 0, peoplePending: 1 })
    expect(d.reason).toMatch(/A person counts once they have trusted it for 25 days \(minAgeDays 25\)\.$/)
    expect(d.people[0]).toMatchObject({ counts: false, countsFrom: new Date(NOW + 5 * DAY).toISOString() })
  })
  it('the tier never moves with it: same tier and same per-context counts under every age', () => {
    const tier = calculateAgentTier(summarizeAttesters(THREE.status === 'found' ? THREE.attested! : [], NOW), []).tier
    const base = gate(THREE, { minPeople: 1 })
    for (const minAgeDays of [0, 1, 7, 30, 365]) {
      const d = gate(THREE, { minPeople: 1, minAgeDays })
      expect(d.tier).toBe(tier)
      expect(d.areas).toEqual(base.areas)
    }
    // And a minTier answer states the tier's own rule.
    expect(gate(THREE).policy).toEqual({ minTier: 'trusted', minAgeDays: 7 })
    expect(gate(THREE).reason).toMatch(/A person counts toward the tier once they have trusted it for 7 days\.$/)
  })
})

describe('people, never money — and nothing about a price', () => {
  it('a thousand times the amount is still one person', () => {
    const small = gate(found(raw('AI / Coding', [[W(1), 30, E16]])), { minPeople: 2 })
    const whale = gate(found(raw('AI / Coding', [[W(1), 30, 1000n * E16]])), { minPeople: 2 })
    expect(whale).toMatchObject({ decision: 'deny', peopleVouching: 1 })
    expect({ ...whale, areas: null }).toEqual({ ...small, areas: null })
  })
  it('no answer carries a price, a position value or a share count', () => {
    const answers = [gate(THREE), gate(THREE, { minPeopleITrust: 1 }, { about: ITEM, id: ID, trustedWallets: [W(1)] }), gate({ status: 'found', attested: [] }), gate({ status: 'unread' })]
    const keys = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : [])
    for (const a of answers) {
      expect(keys(a).join(' ')).not.toMatch(/price|value|worth|pnl|shares|redeem|market|profit/i)
      expect(`${a.reason} ${a.summary}`).not.toMatch(/price|worth|profit|redeem|market/i)
    }
  })
  it('the gate has its own words: it never imports the screens\' copy', async () => {
    const { readFileSync } = await import('node:fs')
    for (const f of ['../trust-gate.ts', '../gate-any-id.ts', '../gate-route.ts', '../gate-docs.ts']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toMatch(/people-copy/)
    }
  })
})
