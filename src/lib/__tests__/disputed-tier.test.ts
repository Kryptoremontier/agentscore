/**
 * Etap 11, commit 2: Disputed (thesis §6 P3, plan §5.5 rules 8–9).
 *
 *   Disputed = at least 2 people against, at least 0.05 tTRUST behind them, and at least one in
 *   three of everyone who spoke. People = wallets that count: past the dust floor, there for 7 days.
 *   A Disputed item is never Established or Verified: `tier` is `unverified` with `disputed: true`,
 *   and on screen it reads Disputed. One wallet can never make an item Disputed.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { aggregateAttestations, type RawAttestation, type AttesterPosition } from '../attestation-reader'
import { agentTierOf, summarizeAttesters, summarizeAgainst } from '../agent-profile'
import { calculateAgentTier, isDisputed, DISPUTED_RULE, AGENT_TIER_LADDER, AGENT_TIER_DISPUTED_DISPLAY } from '../agent-tier'
import { DISPUTED_LABEL, DISPUTED_SENTENCE, TIER_TOOLTIP, TIER_LABEL, EXPLAINERS } from '../people-copy'
import { DISPUTED_MAPPING } from '../trust-gate'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'

const AGENT = '0x' + 'd1'.repeat(32)
const ctx = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!
const CODING = ctx('AI / Coding'), SOCIAL = ctx('Social')
const W = (n: number) => `0x${String(n).padStart(40, '0')}`
const E = (t: string) => BigInt(Math.round(Number(t) * 1e6)) * 10n ** 12n
const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 9, 12)
const OLD = NOW - 30 * DAY
/** What the vault keeps of the default 0.04 tTRUST Trust. */
const KEPT = E('0.0396')
const pos = (wallet: string, putInWei = KEPT, since: number | null = OLD): AttesterPosition => ({ wallet, shares: putInWei, putInWei, since })
const triple = (domain = CODING, support: AttesterPosition[] = [], oppose: AttesterPosition[] = []): RawAttestation =>
  ({ tripleId: `t-${domain.label}`, agentId: AGENT, agentName: 'Agent', domainTermId: domain.termId, supportPositions: support, opposePositions: oppose })
/** `f` people for and `a` people against, one trust context, everyone old enough, the default amount. */
const sides = (f: number, a: number) => aggregateAttestations([triple(CODING,
  Array.from({ length: f }, (_, i) => pos(W(100 + i))),
  Array.from({ length: a }, (_, i) => pos(W(200 + i))),
)])
const tierOf = (f: number, a: number) => agentTierOf(sides(f, a), NOW)

describe('the rule', () => {
  it('the numbers: 2 people, 0.05 tTRUST, one in three', () => {
    expect(DISPUTED_RULE).toEqual({ minAgainst: 2, minAgainstWei: 5n * 10n ** 16n, oneIn: 3 })
    // The Established rung's own numbers, on the other side.
    expect(DISPUTED_RULE.minAgainst).toBe(AGENT_TIER_LADDER.trusted.minAttesters)
    expect(DISPUTED_RULE.minAgainstWei).toBe(AGENT_TIER_LADDER.trusted.minAttestedWei)
  })

  it('3 for and 2 against: Disputed', () => {
    expect(tierOf(3, 2)).toMatchObject({ disputed: true, tier: 'unverified', attesters: 3, against: 2, againstWei: 2n * KEPT })
  })

  it('10 for and 2 against: not Disputed, and both sides are still there to show', () => {
    expect(tierOf(10, 2)).toMatchObject({ disputed: false, tier: 'verified', attesters: 10, against: 2 })
  })

  it('1 for and 1 against: nothing — Unverified, not Disputed', () => {
    expect(tierOf(1, 1)).toMatchObject({ disputed: false, tier: 'unverified', attesters: 1, against: 1 })
  })

  it('the edge of one in three: 4 for and 2 against is Disputed, 5 for and 2 against is not', () => {
    expect(tierOf(4, 2).disputed).toBe(true)
    expect(tierOf(5, 2)).toMatchObject({ disputed: false, tier: 'verified' })
    expect(isDisputed(4, 2, 2n * KEPT)).toBe(true)
    expect(isDisputed(5, 2, 2n * KEPT)).toBe(false)
  })

  it('nobody for and 2 against: Disputed', () => {
    expect(tierOf(0, 2)).toMatchObject({ disputed: true, tier: 'unverified', attesters: 0, against: 2 })
  })

  it('one wallet can never make an item Disputed, whatever it puts in', () => {
    const entries = aggregateAttestations([triple(CODING, [pos(W(1))], [pos(W(9), E('50'))])])
    expect(agentTierOf(entries, NOW)).toMatchObject({ disputed: false, against: 1 })
    // … and not by being against it for every trust context either: still one person.
    const everywhere = aggregateAttestations([
      triple(CODING, [pos(W(1))], [pos(W(9), E('5'))]),
      triple(SOCIAL, [], [pos(W(9), E('5'))]),
    ])
    expect(agentTierOf(everywhere, NOW)).toMatchObject({ disputed: false, against: 1 })
  })

  // The plan's thesis text (P3) asks for 0.05 tTRUST behind the people against. Two people past
  // the dust floor with less than that between them do not dispute anything.
  it('2 people against with less than 0.05 tTRUST behind them: not Disputed', () => {
    const entries = aggregateAttestations([triple(CODING, [pos(W(1))], [pos(W(8), E('0.02')), pos(W(9), E('0.02'))])])
    expect(agentTierOf(entries, NOW)).toMatchObject({ disputed: false, against: 2, againstWei: E('0.04') })
    const enough = aggregateAttestations([triple(CODING, [pos(W(1))], [pos(W(8), E('0.025')), pos(W(9), E('0.025'))])])
    expect(agentTierOf(enough, NOW).disputed).toBe(true)
  })

  it('dust against never counts, however many wallets', () => {
    const entries = aggregateAttestations([triple(CODING, [pos(W(1))], Array.from({ length: 30 }, (_, i) => pos(W(300 + i), E('0.005'))))])
    expect(agentTierOf(entries, NOW)).toMatchObject({ disputed: false, against: 0 })
  })

  it('a wallet on both sides of the statement is not a person against', () => {
    const entries = aggregateAttestations([triple(CODING, [pos(W(1)), pos(W(9))], [pos(W(8)), pos(W(9))])])
    // W(9) is on neither side: 1 for, 1 against.
    expect(agentTierOf(entries, NOW)).toMatchObject({ disputed: false, attesters: 1, against: 1 })
  })

  it('a hand-built summary with nothing that counts cannot dispute', () => {
    const fake = [{ wallet: W(1), domains: ['Social'], totalStake: E('9'), countedStake: 0n }, { wallet: W(2), domains: ['Social'], totalStake: E('9'), countedStake: 0n }]
    expect(calculateAgentTier([], fake)).toMatchObject({ disputed: false, against: 0 })
  })
})

describe('a Disputed item is never Established or Verified', () => {
  it('3 people for would make it Verified; with 2 against it is `unverified` with `disputed: true`', () => {
    const entries = sides(3, 2)
    expect(calculateAgentTier(summarizeAttesters(entries, NOW), []).tier).toBe('verified')
    const tier = agentTierOf(entries, NOW)
    expect(tier.tier).toBe('unverified')
    expect(tier.disputed).toBe(true)
    // The people for are still counted and still said.
    expect(tier).toMatchObject({ attesters: 3, attestedWei: 3n * KEPT })
  })

  it('the chip reads Disputed; the API value stays one of the three tiers', () => {
    const tier = tierOf(2, 2)
    expect(tier.display).toBe(AGENT_TIER_DISPUTED_DISPLAY)
    expect(tier.display.label).toBe('Disputed')
    expect(tier.display.tier).toBe('unverified')
    expect(['unverified', 'trusted', 'verified']).toContain(tier.tier)
    // Not Disputed: the tier's own chip, as before.
    expect(tierOf(2, 0).display.label).toBe(TIER_LABEL.trusted)
  })

  it('the tier needs both sides: it cannot be asked with one', () => {
    expect(calculateAgentTier.length).toBe(2)
    // No surface computes a tier from the people for alone.
    const root = join(__dirname, '..', '..')
    for (const f of ['lib/api-data.ts', 'lib/check-agent.ts', 'lib/north-star.ts', 'lib/trust-gate.ts', 'lib/your-trust.ts', 'lib/item-tiles.ts', 'lib/agent-list.ts', 'app/agents/agents-client.tsx', 'app/agents/[id]/agent-detail-client.tsx']) {
      const src = readFileSync(join(root, f), 'utf8')
      expect(src, f).not.toMatch(/calculateAgentTier\(\s*summarizeAttesters\([^)]*\)\s*\)/)
      expect(src, f).toMatch(/agentTierOf\(|calculateAgentTier\([^)]*summarizeAgainst\(|calculateAgentTier\(summary, against\)/)
    }
  })
})

describe('7 days, on both sides', () => {
  const YOUNG = NOW - 2 * DAY
  it('a person against younger than 7 days does not dispute; the tier says from when it would', () => {
    const entries = aggregateAttestations([triple(CODING,
      [pos(W(1)), pos(W(2)), pos(W(3))],
      [pos(W(8)), pos(W(9), KEPT, YOUNG)],
    )])
    const tier = agentTierOf(entries, NOW)
    expect(tier).toMatchObject({ disputed: false, tier: 'verified', against: 1, againstPending: 1, disputedFrom: YOUNG + 7 * DAY })
    // The day that person counts.
    expect(agentTierOf(entries, YOUNG + 7 * DAY)).toMatchObject({ disputed: true, tier: 'unverified', against: 2, againstPending: 0, disputedFrom: null })
  })

  it('a start that could not be read never disputes and is promised no date', () => {
    const entries = aggregateAttestations([triple(CODING, [pos(W(1))], [pos(W(8)), pos(W(9), KEPT, null)])])
    expect(agentTierOf(entries, NOW)).toMatchObject({ disputed: false, against: 1, againstPending: 1, disputedFrom: null })
  })

  it('no higher tier is promised when the people already here end in a dispute', () => {
    // 1 counted for, 1 for waiting (would make it Established on day 5), 2 against waiting (day 6).
    const entries = aggregateAttestations([triple(CODING,
      [pos(W(1)), pos(W(2), KEPT, NOW - 2 * DAY)],
      [pos(W(8), KEPT, NOW - 1 * DAY), pos(W(9), KEPT, NOW - 1 * DAY)],
    )])
    const tier = agentTierOf(entries, NOW)
    expect(tier).toMatchObject({ disputed: false, tier: 'unverified', attestersPending: 1, againstPending: 2, pending: null, disputedFrom: NOW + 6 * DAY })
  })

  it('people for who are waiting still get their date when nobody against ends it', () => {
    const entries = aggregateAttestations([triple(CODING, [pos(W(1)), pos(W(2), KEPT, NOW - 2 * DAY)], [pos(W(8))])])
    expect(agentTierOf(entries, NOW)).toMatchObject({ disputed: false, pending: { tier: 'trusted', from: NOW + 5 * DAY }, disputedFrom: null })
  })

  it('a dispute that the people for outgrow: Disputed now, and it says nothing false about later', () => {
    // 2 for, 2 against counted (Disputed); 3 more for waiting → 5 for / 2 against is not Disputed.
    const entries = aggregateAttestations([triple(CODING,
      [pos(W(1)), pos(W(2)), pos(W(3), KEPT, NOW - DAY), pos(W(4), KEPT, NOW - DAY), pos(W(5), KEPT, NOW - DAY)],
      [pos(W(8)), pos(W(9))],
    )])
    const tier = agentTierOf(entries, NOW)
    expect(tier).toMatchObject({ disputed: true, tier: 'unverified', disputedFrom: null })
    expect(tier.pending).toEqual({ tier: 'verified', from: NOW + 6 * DAY })
  })
})

describe('the words', () => {
  it('Disputed is a label on screen, with the rule in one sentence; the API mapping says it is a field, not a tier value', () => {
    expect(DISPUTED_LABEL).toBe('Disputed')
    expect(DISPUTED_SENTENCE).toBe('Disputed: at least 2 people, with at least 0.05 tTRUST behind them, and at least one in three of everyone who spoke, are against it.')
    expect(TIER_TOOLTIP).toContain(DISPUTED_SENTENCE)
    expect(TIER_TOOLTIP).toContain('one wallet can never lift it or make it Disputed')
    expect(EXPLAINERS.tiers.text).toContain(DISPUTED_SENTENCE)
    expect(DISPUTED_MAPPING).toContain('`tier: "unverified"` with `disputed: true`')
    expect(DISPUTED_MAPPING).toContain('never Established or Verified')
    expect(DISPUTED_MAPPING).toContain('at least 2 people against, with at least 0.05 tTRUST behind them, and at least one in three of everyone who spoke')
  })

  it('llms.txt, SKILL.md and /docs carry the mapping', () => {
    const root = join(__dirname, '..', '..', '..')
    expect(readFileSync(join(root, 'src/app/llms.txt/route.ts'), 'utf8')).toContain('${DISPUTED_MAPPING}')
    expect(readFileSync(join(root, 'src/app/docs/page.tsx'), 'utf8')).toContain('{DISPUTED_MAPPING}')
    const skill = readFileSync(join(root, 'SKILL.md'), 'utf8')
    expect(skill).toContain('`tier.disputed: true`')
    expect(skill).toContain('not a fourth tier value')
  })

  it('the thesis says the same rule (§6) and the two sides (§4)', () => {
    const thesis = readFileSync(join(__dirname, '..', '..', '..', 'docs', 'AGENTSCORE_CORE_THESIS.md'), 'utf8')
    expect(thesis).toContain('at least 2 people against, at least 0.05 tTRUST behind them, and at least one in three of everyone who spoke')
    expect(thesis).toContain('its `tier` is `unverified` with `disputed: true`')
    expect(thesis).toContain('One wallet, one side.')
    expect(thesis).toContain('it didn\'t work for me, for this trust context')
  })
})

describe('the chip and its line', () => {
  it('a Disputed row always shows its chip, and the line says how many of the people who count are against it', async () => {
    const { cardAttestationView, tierChipOf } = await import('../agent-list')
    const { tierNote } = await import('../people-copy')
    const view = cardAttestationView(sides(3, 2))
    const chip = tierChipOf(new Map([[AGENT, view]]), AGENT)
    expect(chip?.label).toBe('Disputed')
    const tier = agentTierOf(sides(3, 2), NOW)
    expect(tierNote(tier, 3)).toBe('2 of 5 people who count are against it')
    // Unverified and not Disputed: no chip on the row, as before.
    expect(tierChipOf(new Map([[AGENT, cardAttestationView(sides(1, 1))]]), AGENT)).toBeNull()
  })

  it('people against who are waiting: the line names the day it becomes Disputed', async () => {
    const { tierNote } = await import('../people-copy')
    const entries = aggregateAttestations([triple(CODING, [pos(W(1)), pos(W(2))], [pos(W(8)), pos(W(9), KEPT, Date.UTC(2026, 11, 8, 12))])])
    const tier = agentTierOf(entries, NOW)
    expect(tier).toMatchObject({ tier: 'trusted', disputed: false })
    expect(tierNote(tier, 3)).toBe('2 of 3 people needed to verify · Disputed from Dec 15')
  })
})
