/**
 * Etap 11, commit 5: the caller can refuse disputed tools.
 *
 *   - `maxPeopleAgainst` (people policies) refuses on the people against who count. Left out (Etap 12):
 *     no limit on the number, but a Disputed item is denied; given, exactly the caller's limit.
 *   - A `minTier` policy denies a Disputed item by the tier rule.
 *   - `signal`: `disputed` (the tier says so), `mixed` (people on both sides, not Disputed),
 *     `against` (only people against, not Disputed), `pending` (nobody counts yet).
 *   - `people[]` carries `side: "against"`; `peopleYouTrust` counts both sides.
 *   - Wording: nobody counting and somebody waiting reads "No one counts yet: 1 person trusts it
 *     and counts from <date>."
 *   - People, never money; one wallet, one side; 7 days on both sides; a failed read is unknown.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  decideTrustGate, parseGatePolicy, DEFAULT_GATE_POLICY, GATE_NOBODY, GATE_PEOPLE_MAX, GATE_SIGNALS,
  type GateAbout, type GateContext, type GatePolicy, type GateSubject,
} from '../trust-gate'
import { gatePageQuery, gatePolicyQuery, GATE_POLICY_PARAMS } from '../gate-page'
import { GATE_SIGNAL_MEANINGS, GATE_MAX_AGAINST_MEANING, ASK_FIRST_RULE } from '../gate-docs'
import { aggregateAttestations, type RawAttestation } from '../attestation-reader'
import { agentTierOf, summarizeAgainst, countedAttesters } from '../agent-profile'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'

const NOW = Date.UTC(2026, 11, 9, 12, 0)
const DAY = 24 * 60 * 60 * 1000
const META = { dataAgeSeconds: 7, dataReadAt: new Date(NOW - 7000).toISOString() }
const termOf = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!.termId
const W = (i: number) => `0x${i.toString(16).padStart(40, '0')}`
const E16 = 10n ** 16n

type Pos = [wallet: string, daysAgo: number | null, wei?: bigint]
const positions = (list: Pos[]) => list.map(([wallet, daysAgo, wei = 4n * E16]) => ({ wallet, shares: wei, putInWei: wei, since: daysAgo === null ? null : NOW - daysAgo * DAY }))
const raw = (area: string, trust: Pos[], against: Pos[] = []): RawAttestation => ({
  tripleId: `t-${area}`, agentId: 'x', agentName: 'x', domainTermId: termOf(area),
  supportPositions: positions(trust), opposePositions: positions(against),
})
const found = (...r: RawAttestation[]): GateSubject => ({ status: 'found', attested: aggregateAttestations(r) })
const ITEM: GateAbout = { kind: 'item', name: 'github.com/owner/repo', address: 'github.com/owner/repo', atom: true }
const ID = `0x${'6c'.repeat(32)}`
const gate = (s: GateSubject, p: GatePolicy = DEFAULT_GATE_POLICY, ctx: GateContext = { about: ITEM, id: ID }) => decideTrustGate(s, p, META, NOW, ctx)
const policyOf = (input: Parameters<typeof parseGatePolicy>[0]) => {
  const r = parseGatePolicy(input)
  if (!r.ok) throw new Error(r.error)
  return r
}
const old = (from: number, n: number): Pos[] => Array.from({ length: n }, (_, i) => [W(from + i), 30 + i] as Pos)

/** 3 for, 2 against, all old enough: Disputed. */
const DISPUTED = found(raw('AI / Coding', old(1, 3), old(101, 2)))
/** 10 for, 2 against: Verified, both sides there. */
const MIXED = found(raw('AI / Coding', old(1, 10), old(101, 2)))

describe('the policy input', () => {
  it('maxPeopleAgainst goes with the people policies; 0 is a limit, left out is none', () => {
    expect(policyOf({ minPeople: '1', maxPeopleAgainst: '0' }).policy).toEqual({ minPeople: 1, maxPeopleAgainst: 0 })
    expect(policyOf({ minPeople: 2, area: 'social', maxPeopleAgainst: 3, minAgeDays: 0 }).policy).toEqual({ minPeople: 2, area: 'Social', minAgeDays: 0, maxPeopleAgainst: 3 })
    expect(policyOf({ minPeopleITrust: 1, trustedWallets: [W(1)], maxPeopleAgainst: 1 }).policy).toEqual({ minPeopleITrust: 1, maxPeopleAgainst: 1 })
    expect(policyOf({ minPeople: 1 }).policy).toEqual({ minPeople: 1 })
    // REST hands an absent parameter over as null.
    expect(policyOf({ minPeople: '1', maxPeopleAgainst: null }).policy).toEqual({ minPeople: 1 })
  })

  it('a value that is not a whole number from 0 up is refused, never guessed', () => {
    for (const bad of ['-1', 'x', '1.5', -1, 1.5, '1e3']) {
      const r = parseGatePolicy({ minPeople: 1, maxPeopleAgainst: bad })
      expect(r, String(bad)).toEqual({ ok: false, error: 'maxPeopleAgainst must be a whole number, 0 or more (leave it out for no limit).' })
    }
  })

  it('with minTier, or with no policy, it is refused and says why', () => {
    for (const input of [{ minTier: 'trusted', maxPeopleAgainst: 0 }, { maxPeopleAgainst: 0 }]) {
      const r = parseGatePolicy(input)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error).toMatch(/maxPeopleAgainst goes with minPeople or minPeopleITrust\. minTier needs none: a Disputed item is never Established or Verified\./)
    }
  })

  it('the page and the endpoint carry it: the same parameter, the same policy', () => {
    expect(GATE_POLICY_PARAMS).toContain('maxPeopleAgainst')
    expect(readFileSync(join(__dirname, '..', 'gate-route.ts'), 'utf8')).toContain("maxPeopleAgainst: q.get('maxPeopleAgainst')")
    const asked = gatePageQuery({ q: 'github.com/owner/repo', minPeople: '1', maxPeopleAgainst: '0' })
    expect(asked.policyQuery).toBe('minPeople=1&maxPeopleAgainst=0')
    expect(policyOf(asked.input).policy).toEqual({ minPeople: 1, maxPeopleAgainst: 0 })
    expect(gatePolicyQuery({ minPeople: 1, maxPeopleAgainst: 0 })).toBe('minPeople=1&maxPeopleAgainst=0')
    // Etap 14f: the tool is registered from lib/mcp-gate-tool.ts (inputs in lib/mcp-gate-inputs.ts), on both MCP servers.
    const mcp = readFileSync(join(__dirname, '..', 'mcp-gate-inputs.ts'), 'utf8') + readFileSync(join(__dirname, '..', 'mcp-gate-tool.ts'), 'utf8')
    expect(mcp).toMatch(/maxPeopleAgainst: z\.number\(\)\.int\(\)\.min\(0\)\.optional\(\)/)
    expect(mcp).toContain('parseGatePolicy({ minTier, minPeople, minPeopleITrust, trustedWallets, area, minAgeDays, maxPeopleAgainst, policy })')
  })
})

describe('minTier: a Disputed item is denied by the tier rule', () => {
  it('3 for and 2 against: Disputed, deny under Established and under Verified', () => {
    for (const minTier of ['trusted', 'verified'] as const) {
      const d = gate(DISPUTED, { minTier })
      expect(d).toMatchObject({ decision: 'deny', tier: 'unverified', disputed: true, signal: 'disputed', peopleVouching: 3, peopleAgainst: 2, peopleAgainstPending: 0 })
      expect(d.reason).toMatch(/^Disputed: 3 people trust it and 2 are against it\. A Disputed item is never Established or Verified, so it does not meet your minimum of /)
      expect(d.reason).toMatch(/A person counts toward the tier once they have trusted it for 7 days\.$/)
    }
  })

  it('without the people against, the same three people are Verified and allowed', () => {
    expect(gate(found(raw('AI / Coding', old(1, 3))), { minTier: 'verified' })).toMatchObject({ decision: 'allow', tier: 'verified', disputed: false, signal: 'trusted', peopleAgainst: 0 })
  })

  it('10 for and 2 against: allowed, and the answer still says who is against it', () => {
    const d = gate(MIXED)
    expect(d).toMatchObject({ decision: 'allow', tier: 'verified', disputed: false, signal: 'mixed', peopleVouching: 10, peopleAgainst: 2 })
    expect(d.reason).toMatch(/which meets your minimum of Established \(`trusted`\)\. 2 people are against it\. A person counts toward the tier/)
    expect(d.summary).toBe('10 people trust it for AI / Coding. 2 people are against it.')
    expect(d.areasAgainst).toEqual([{ area: 'AI / Coding', people: 2 }])
    // `areas` is the people who trust it, exactly as before: three keys, no other side in it.
    expect(Object.keys(d.areas![0]).sort()).toEqual(['area', 'people', 'tTrust'])
  })

  it('the gate\'s Disputed is the tier\'s own (never a second rule)', () => {
    for (const s of [DISPUTED, MIXED, found(raw('AI / Coding', old(1, 1), old(101, 1)))]) {
      if (s.status !== 'found' || !s.attested) throw new Error('fixture')
      const tier = agentTierOf(s.attested, NOW)
      const d = gate(s)
      expect(d.disputed).toBe(tier.disputed)
      expect(d.tier).toBe(tier.tier)
      expect(d.peopleAgainst).toBe(countedAttesters(summarizeAgainst(s.attested, NOW)).length)
    }
  })
})

describe('people policies: a Disputed item is denied unless the caller sets a limit (Etap 12)', () => {
  it('default: a Disputed item is denied, and the reason says it is Disputed and by how many people', () => {
    const d = gate(DISPUTED, { minPeople: 1 })
    expect(d).toMatchObject({ decision: 'deny', disputed: true, signal: 'disputed', peopleVouching: 3, peopleAgainst: 2 })
    expect(d.reason).toBe(
      'Disputed: 3 people trust it and 2 are against it, so it is denied: your policy sets no limit of its own on people against it (maxPeopleAgainst). ' +
      '3 people trust it; your policy needs at least 1. 2 people are against it; your policy sets no limit on that (maxPeopleAgainst). ' +
      'A person counts once they have trusted it for 7 days.')
  })

  it('default, the people this caller trusts: a Disputed item is denied too', () => {
    const circle = [1, 2, 3].map((i) => W(i).toLowerCase())
    const d = decideTrustGate(DISPUTED, { minPeopleITrust: 1 }, META, NOW, { about: ITEM, id: ID, trustedWallets: circle })
    expect(d).toMatchObject({ decision: 'deny', disputed: true, peopleYouTrust: { count: 3 } })
    expect(d.reason).toMatch(/^Disputed: 3 people trust it and 2 are against it, so it is denied/)
  })

  it('an explicit limit is exactly that limit, Disputed or not', () => {
    // 2 people against who count: a limit of 2 lets it through, a limit of 1 does not.
    const two = gate(DISPUTED, { minPeople: 1, maxPeopleAgainst: 2 })
    expect(two).toMatchObject({ decision: 'allow', disputed: true, peopleAgainst: 2 })
    expect(two.reason).toMatch(/2 people are against it; your policy allows at most 2\. It is Disputed by the tier rule \(`disputed: true`\); your limit decides\./)
    expect(two.reason).not.toMatch(/so it is denied/)
    expect(gate(DISPUTED, { minPeople: 1, maxPeopleAgainst: 1 }).decision).toBe('deny')
    const circle = [1, 2, 3].map((i) => W(i).toLowerCase())
    expect(decideTrustGate(DISPUTED, { minPeopleITrust: 1, maxPeopleAgainst: 5 }, META, NOW, { about: ITEM, id: ID, trustedWallets: circle }).decision).toBe('allow')
  })

  it('not Disputed: no limit means no limit (10 for, 2 against is a yes)', () => {
    const d = gate(MIXED, { minPeople: 1 })
    expect(d).toMatchObject({ decision: 'allow', disputed: false, peopleAgainst: 2 })
    expect(d.reason).toMatch(/2 people are against it; your policy sets no limit on that \(maxPeopleAgainst\)\./)
  })

  it('maxPeopleAgainst 0: one person against who counts is a deny', () => {
    const one = found(raw('AI / Coding', old(1, 3), old(101, 1)))
    const d = gate(one, { minPeople: 1, maxPeopleAgainst: 0 })
    expect(d).toMatchObject({ decision: 'deny', peopleVouching: 3, peopleAgainst: 1, signal: 'mixed', policy: { minPeople: 1, maxPeopleAgainst: 0, minAgeDays: 7 } })
    expect(d.reason).toBe('3 people trust it; your policy needs at least 1. 1 person is against it; your policy allows at most 0. A person counts once they have trusted it for 7 days.')
    // The limit is the caller's: with 1 allowed the same people are a yes.
    expect(gate(one, { minPeople: 1, maxPeopleAgainst: 1 }).decision).toBe('allow')
    // Nobody against: the limit is met, and the reason says what it looked at.
    const none = gate(found(raw('AI / Coding', old(1, 1))), { minPeople: 1, maxPeopleAgainst: 0 })
    expect(none.decision).toBe('allow')
    expect(none.reason).toMatch(/No one is against it; your policy allows at most 0\./)
  })

  it('7 days on both sides: a person against who is younger is pending, said, and does not refuse yet', () => {
    const s = found(raw('AI / Coding', old(1, 2), [[W(101), 2]]))
    const d = gate(s, { minPeople: 1, maxPeopleAgainst: 0 })
    expect(d).toMatchObject({ decision: 'allow', peopleAgainst: 0, peopleAgainstPending: 1, signal: 'mixed' })
    expect(d.reason).toMatch(/No one is against it; your policy allows at most 0\. 1 more person is against it and does not count yet\./)
    expect(d.summary).toBe('2 people trust it for AI / Coding. 1 person is against it (not counted yet).')
    // The caller's own age rule applies to both sides: with 0 days that person counts, and refuses.
    expect(gate(s, { minPeople: 1, maxPeopleAgainst: 0, minAgeDays: 0 })).toMatchObject({ decision: 'deny', peopleAgainst: 1, peopleAgainstPending: 0 })
  })

  it('the trust context: only the people against it for that context count against the limit', () => {
    const s = found(raw('AI / Coding', old(1, 2)), raw('Social', old(1, 1), old(101, 1)))
    expect(gate(s, { minPeople: 1, area: 'AI / Coding', maxPeopleAgainst: 0 })).toMatchObject({ decision: 'allow', peopleAgainst: 0 })
    const social = gate(s, { minPeople: 1, area: 'Social', maxPeopleAgainst: 0 })
    expect(social).toMatchObject({ decision: 'deny', peopleAgainst: 1 })
    expect(social.reason).toMatch(/1 person is against it for Social; your policy allows at most 0\./)
  })

  it('people, never money: the amount behind a person against decides nothing past the dust floor', () => {
    const small = gate(found(raw('AI / Coding', old(1, 2), [[W(101), 30, E16]])), { minPeople: 1, maxPeopleAgainst: 0 })
    const large = gate(found(raw('AI / Coding', old(1, 2), [[W(101), 30, 500n * E16]])), { minPeople: 1, maxPeopleAgainst: 0 })
    expect([small.decision, small.peopleAgainst]).toEqual(['deny', 1])
    expect([large.decision, large.peopleAgainst]).toEqual(['deny', 1])
    expect(large.reason).toBe(small.reason)
    // Under the dust floor: not a person, on either side.
    const dust = gate(found(raw('AI / Coding', old(1, 2), [[W(101), 30, E16 / 2n]])), { minPeople: 1, maxPeopleAgainst: 0 })
    expect(dust).toMatchObject({ decision: 'allow', peopleAgainst: 0, peopleAgainstPending: 0, signal: 'trusted' })
  })

  it('one wallet, one side: a wallet on both sides of the statement counts on neither', () => {
    const s = found(raw('AI / Coding', [...old(1, 2), [W(9), 30]], [[W(9), 30]]))
    const d = gate(s, { minPeople: 1, maxPeopleAgainst: 0 })
    expect(d).toMatchObject({ decision: 'allow', peopleVouching: 2, peopleAgainst: 0, signal: 'trusted' })
    expect(d.people.map((p) => p.wallet)).not.toContain(W(9))
  })
})

describe('signal', () => {
  it('each value, from the people alone', () => {
    expect(gate(found(raw('AI / Coding', old(1, 1)))).signal).toBe('trusted')
    expect(gate(found(raw('AI / Coding', []))).signal).toBe('none')
    expect(gate({ status: 'found', attested: null }).signal).toBe('unknown')
    // Nobody counts yet, on either side.
    expect(gate(found(raw('AI / Coding', [[W(1), 2]]))).signal).toBe('pending')
    expect(gate(found(raw('AI / Coding', [[W(1), 2]], [[W(2), 1]]))).signal).toBe('pending')
    expect(gate(found(raw('AI / Coding', [], [[W(2), 1]]))).signal).toBe('pending')
    // People on both sides, not Disputed.
    expect(gate(found(raw('AI / Coding', old(1, 1), old(101, 1)))).signal).toBe('mixed')
    expect(gate(MIXED).signal).toBe('mixed')
    // Only against, not Disputed: one person can never make an item Disputed.
    const lone = gate(found(raw('AI / Coding', [], old(101, 1))))
    expect(lone).toMatchObject({ signal: 'against', disputed: false, decision: 'deny', peopleAgainst: 1 })
    expect(lone.summary).toBe('Nobody trusts it. 1 person is against it.')
    // The tier says Disputed.
    expect(gate(DISPUTED).signal).toBe('disputed')
    expect(gate(found(raw('AI / Coding', [], old(101, 2)))).signal).toBe('disputed')
  })

  it('never `trusted` while nobody counts', () => {
    const young = gate(found(raw('AI / Coding', [[W(1), 2], [W(2), 6]])), { minPeople: 1 })
    expect(young).toMatchObject({ signal: 'pending', peopleVouching: 0, peoplePending: 2, decision: 'deny' })
    // The caller's own age rule decides who counts for the signal too.
    expect(gate(found(raw('AI / Coding', [[W(1), 2]])), { minPeople: 1, minAgeDays: 0 })).toMatchObject({ signal: 'trusted', peopleVouching: 1, decision: 'allow' })
  })

  it('an item with people only against is not "nobody has said anything"', () => {
    const d = gate(found(raw('AI / Coding', [], old(101, 1))), { minPeople: 1 })
    expect(d.reason).not.toBe(GATE_NOBODY)
    expect(d.summary).not.toBe(GATE_NOBODY)
    expect(d.people).toHaveLength(1)
  })

  it('documented: every value has its meaning, and nothing is marked reserved', () => {
    expect(GATE_SIGNAL_MEANINGS.map((m) => m.signal)).toEqual([...GATE_SIGNALS])
    expect(GATE_SIGNAL_MEANINGS.some((m) => m.reserved)).toBe(false)
    expect(GATE_SIGNAL_MEANINGS.find((m) => m.signal === 'pending')!.meaning).toMatch(/none of them counts yet/)
    expect(GATE_MAX_AGAINST_MEANING).toMatch(/Left out = no limit on the number, but a Disputed item is denied/)
    expect(ASK_FIRST_RULE).toMatch(/`"disputed"`, `"mixed"` or `"against"`/)
    const root = join(__dirname, '..', '..', '..')
    const skill = readFileSync(join(root, 'SKILL.md'), 'utf8')
    for (const word of ['`pending`', '`mixed`', '`against`', '`disputed`', '`maxPeopleAgainst`', '`data.peopleAgainst`', '`data.areasAgainst`']) expect(skill, word).toContain(word)
    expect(skill).not.toMatch(/reserved and never returned/)
    const llms = readFileSync(join(root, 'src', 'app', 'llms.txt', 'route.ts'), 'utf8')
    for (const word of ['maxPeopleAgainst', 'peopleAgainst', 'areasAgainst', 'disputed']) expect(llms, word).toContain(word)
    const docs = readFileSync(join(root, 'src', 'app', 'docs', 'page.tsx'), 'utf8')
    expect(docs).toContain('GATE_MAX_AGAINST_MEANING')
  })
})

describe('the wording: nobody counts yet', () => {
  it('0 counting, 1 waiting: "No one counts yet: 1 person trusts it and counts from <date>."', () => {
    const s = found(raw('AI / Coding', [[W(1), 2]])) // started Dec 7, counts from Dec 14
    const byPeople = gate(s, { minPeople: 1 })
    expect(byPeople.reason).toBe('No one counts yet: 1 person trusts it and counts from Dec 14. Your policy needs at least 1. A person counts once they have trusted it for 7 days.')
    const byTier = gate(s)
    expect(byTier.reason).toBe(
      'No one counts yet: 1 person trusts it and counts from Dec 14. Unverified; your minimum is Established (`trusted`) (at least 2 people and 0.05 tTRUST behind their trust). ' +
      'A person counts toward the tier once they have trusted it for 7 days.')
    // The sentence it replaces is gone from both.
    for (const d of [byPeople, byTier]) expect(d.reason).not.toMatch(/No one trusts|more person trusts it/)
  })

  it('several waiting: the first date; a start that could not be read: no date is made up', () => {
    const two = gate(found(raw('AI / Coding', [[W(1), 2], [W(2), 5]])), { minPeople: 1, area: 'AI / Coding' })
    expect(two.reason).toMatch(/^No one counts yet: 2 people trust it for AI \/ Coding and the first counts from Dec 11\./)
    const unread = gate(found(raw('AI / Coding', [[W(1), null]])), { minPeople: 1 })
    expect(unread.reason).toMatch(/^No one counts yet: 1 person trusts it, and when they started could not be read\./)
  })

  it('somebody counts, or nobody is there: the sentences from before', () => {
    expect(gate(found(raw('AI / Coding', [[W(1), 30], [W(2), 2]])), { minPeople: 2 }).reason)
      .toBe('1 person trusts it; your policy needs at least 2. 1 more person trusts it and does not count yet. A person counts once they have trusted it for 7 days.')
    const agent: GateContext = { about: { kind: 'agent', name: 'Luda', address: null, atom: true }, id: ID }
    expect(gate(found(raw('AI / Coding', [])), { minPeople: 1 }, agent).reason)
      .toBe('No one trusts this agent; your policy needs at least 1. A person counts once they have trusted it for 7 days.')
  })
})

describe('people[] and peopleYouTrust: both sides', () => {
  it('each person carries the side; the people against are never cut off by the people for', () => {
    const many = gate(found(raw('AI / Coding', old(1, 14), old(101, 2))), { minPeople: 1 })
    expect(many.people).toHaveLength(GATE_PEOPLE_MAX)
    expect(many.peopleMore).toBe(6)
    expect(many.people.filter((p) => p.side === 'against').map((p) => p.wallet).sort()).toEqual([W(101), W(102)].sort())
    expect(many.people.filter((p) => p.side === 'trust')).toHaveLength(8)
    // And the other way round.
    const flipped = gate(found(raw('AI / Coding', old(1, 2), old(101, 14))), { minPeople: 1 })
    expect(flipped.people.filter((p) => p.side === 'trust')).toHaveLength(2)
    expect(flipped.people.filter((p) => p.side === 'against')).toHaveLength(8)
    // A person against has the same fields as a person for: since, counts, countsFrom.
    const young = gate(found(raw('AI / Coding', old(1, 1), [[W(101), 2]])), { minPeople: 1 }).people.find((p) => p.side === 'against')!
    expect(young).toMatchObject({ context: 'AI / Coding', counts: false, since: new Date(NOW - 2 * DAY).toISOString(), countsFrom: new Date(NOW + 5 * DAY).toISOString() })
  })

  it('peopleYouTrust counts both sides: "1 of the people you trust says it didn\'t work."', () => {
    const s = found(raw('AI / Coding', old(1, 3), old(101, 1)))
    const mine = policyOf({ minPeopleITrust: 1, trustedWallets: [W(1), W(101)] })
    const d = gate(s, mine.policy, { about: ITEM, id: ID, trustedWallets: mine.trustedWallets })
    expect(d.peopleYouTrust).toMatchObject({ count: 1, against: 1 })
    expect(Object.keys(d.peopleYouTrust!)).toEqual(['count', 'people', 'against'])
    expect(d.peopleYouTrust!.people.map((p) => [p.wallet, p.side])).toEqual(expect.arrayContaining([[W(1), 'trust'], [W(101), 'against']]))
    expect(d.reason).toMatch(/1 of the people you trust says it worked; your policy needs at least 1\. 1 of the people you trust says it didn’t work\./)
    expect(d.summary).toMatch(/1 of the people you trust is among them\. 1 of the people you trust says it didn’t work\.$/)
    expect(d.decision).toBe('allow')
    // With the caller's own limit, that person refuses it.
    const strict = policyOf({ minPeopleITrust: 1, trustedWallets: [W(1), W(101)], maxPeopleAgainst: 0 })
    expect(gate(s, strict.policy, { about: ITEM, id: ID, trustedWallets: strict.trustedWallets }).decision).toBe('deny')
    // Only against, in the caller's circle.
    const only = policyOf({ minPeople: 1, trustedWallets: [W(101)] })
    const o = gate(s, only.policy, { about: ITEM, id: ID, trustedWallets: only.trustedWallets })
    expect(o.peopleYouTrust).toMatchObject({ count: 0, against: 1 })
    expect(o.summary).toMatch(/ 1 of the people you trust says it didn’t work\.$/)
    expect(o.summary).not.toMatch(/None of the people you trust/)
  })
})

describe('what does not change', () => {
  it('nobody against: every answer from before reads the same, with the additions saying "nobody"', () => {
    const d = gate(found(raw('AI / Coding', old(1, 2))), { minPeople: 1 })
    expect(d).toMatchObject({ decision: 'allow', signal: 'trusted', disputed: false, peopleAgainst: 0, peopleAgainstPending: 0, areasAgainst: [] })
    expect(d.reason).toBe('2 people trust it; your policy needs at least 1. A person counts once they have trusted it for 7 days.')
    expect(d.summary).toBe('2 people trust it for AI / Coding.')
    expect(d.people.every((p) => p.side === 'trust')).toBe(true)
  })

  it('a failed read is unknown, with nothing about either side; no price and no amount for the other side', () => {
    const d = gate({ status: 'found', attested: null }, { minPeople: 1, maxPeopleAgainst: 0 })
    expect(d).toMatchObject({ decision: 'unknown', signal: 'unknown', disputed: null, peopleAgainst: null, peopleAgainstPending: null, areasAgainst: null, people: [] })
    const answer = gate(DISPUTED, { minPeople: 1, maxPeopleAgainst: 0 })
    expect(JSON.stringify(answer.areasAgainst)).not.toMatch(/tTrust|wei|price|value/i)
    for (const p of answer.people) expect(Object.keys(p).sort()).toEqual(['context', 'counts', 'countsFrom', 'name', 'side', 'since', 'wallet'])
  })

  it('the gate still has its own words', () => {
    for (const f of ['trust-gate.ts', 'gate-any-id.ts', 'gate-route.ts', 'gate-docs.ts', 'gate-page.ts']) {
      expect(readFileSync(join(__dirname, '..', f), 'utf8'), f).not.toMatch(/from '\.\/people-copy'/)
    }
  })
})
