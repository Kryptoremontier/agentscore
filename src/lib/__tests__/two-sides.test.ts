/**
 * Etap 11, commit 4: two sides on every surface.
 *
 *   - The count names both sides: "3 people trust it for AI / Coding · 1 person is against it".
 *   - The people list shows the side next to each name and the day; a wallet on both sides is
 *     named with the rule: not counted on either.
 *   - The badge and the link preview have a Disputed state.
 *   - Against is never hidden when it exists: a row with people only against is not "nobody has
 *     spoken", on the card, the list, the tiles or the badge.
 *   - What a person can gain is only in that person's own dialog.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { aggregateAttestations, type RawAttestation, type AttesterPosition } from '../attestation-reader'
import { statementSides, summarizeAttesters, summarizeAgainst } from '../agent-profile'
import { cardAttestationView, cardAttesterLine, vouchOf, trustSections } from '../agent-list'
import { itemTilesOf, itemSections, type ItemsRead } from '../item-tiles'
import { itemCardOf } from '../check-agent'
import { itemOfAddress } from '../item-address'
import { badgeMessage, badgeSvg, DISPUTED_COLOR, type BadgeState } from '../badge'
import { contextSummaries } from '../landing-story'
import {
  peopleAgainst, twoSidesLine, twoSidesShort, badgeSides, sinceLine, SIDE_LABEL, SIDE_HEADING, bothSidesFor, BOTH_SIDES_RULE,
  trustNowLine, TRUST_MEANS, AGAINST_MEANS, NOBODY_VOUCHES, WORDS_NOT_ON_AGENT_SCREENS, BELOW_FLOOR, BADGE_NOTE,
  rowSays,
} from '../people-copy'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'

vi.mock('@/components/shared/PersonName', () => ({ PersonName: ({ wallet }: { wallet: string }) => createElement('span', { 'data-wallet': wallet }, wallet.slice(0, 6)) }))
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: unknown }) => createElement('a', { href, ...rest }, children as never) }))

const AGENT = '0x' + 'e4'.repeat(32)
const ctx = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!
const CODING = ctx('AI / Coding'), SOCIAL = ctx('Social')
const W = (n: number) => `0x${String(n).padStart(40, '0')}`
const E = (t: string) => BigInt(Math.round(Number(t) * 1e6)) * 10n ** 12n
const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 9, 12)
const OLD = NOW - 30 * DAY
const KEPT = E('0.0396')
const pos = (wallet: string, putInWei = KEPT, since: number | null = OLD): AttesterPosition => ({ wallet, shares: putInWei, putInWei, since })
const triple = (domain = CODING, support: AttesterPosition[] = [], oppose: AttesterPosition[] = [], agentId = AGENT): RawAttestation =>
  ({ tripleId: `t-${agentId.slice(2, 6)}-${domain.label}`, agentId, agentName: 'Agent', domainTermId: domain.termId, supportPositions: support, opposePositions: oppose })
const sides = (f: number, a: number) => aggregateAttestations([triple(CODING,
  Array.from({ length: f }, (_, i) => pos(W(100 + i), KEPT, OLD + i * DAY)),
  Array.from({ length: a }, (_, i) => pos(W(200 + i), KEPT, OLD + (10 + i) * DAY)),
)])
const SRC = join(__dirname, '..', '..')
const read = (f: string) => readFileSync(join(SRC, f), 'utf8')

describe('the count names both sides', () => {
  it('the words', () => {
    expect(peopleAgainst(1)).toBe('1 person is against it')
    expect(peopleAgainst(2)).toBe('2 people are against it')
    expect(twoSidesLine(3, ['AI / Coding'], 1)).toBe('3 people trust it for AI / Coding · 1 person is against it')
    expect(twoSidesLine(3, ['AI / Coding', 'Social'], 2)).toBe('3 people trust it for 2 trust contexts · 2 people are against it')
    // Nobody against: the line as it always was.
    expect(twoSidesLine(1, ['Social'], 0)).toBe('1 person trusts it for Social')
    // Nobody for: both facts, never only the first.
    expect(twoSidesLine(0, [], 1)).toBe(`${NOBODY_VOUCHES} · 1 person is against it`)
    expect(twoSidesShort(3, 1)).toBe('3 people trust it · 1 person is against it')
    expect(twoSidesShort(3, 0)).toBe('3 people trust it')
    expect(twoSidesShort(0, 2)).toBe('2 people are against it')
  })

  it('the card and the list row: "3 people trust it for AI / Coding · 1 person is against it"', () => {
    const view = cardAttestationView(sides(3, 1))
    expect(view).toMatchObject({ attesters: 3, against: 1, bothSides: 0, areas: ['AI / Coding'] })
    const line = cardAttesterLine(view)
    expect(line).toMatchObject({ kind: 'some', against: 1, claim: '3 people trust it for AI / Coding · 1 person is against it' })
  })

  it('people only against: the row is not "Nobody trusts it yet" alone, and it is among the ones people have spoken about', () => {
    const view = cardAttestationView(sides(0, 1))
    expect(view).toMatchObject({ attesters: 0, against: 1 })
    expect(cardAttesterLine(view)).toMatchObject({ kind: 'some', claim: `${NOBODY_VOUCHES} · 1 person is against it` })
    const views = new Map([['a', view], ['b', cardAttestationView([])]])
    const rows = [{ id: 'a', vouch: vouchOf(views, 'a') }, { id: 'b', vouch: vouchOf(views, 'b') }]
    expect(rows[0].vouch).toMatchObject({ people: 0, against: 1 })
    const sections = trustSections(rows)!
    expect(sections.trusted.map((r) => r.id)).toEqual(['a'])
    expect(sections.untrusted.map((r) => r.id)).toEqual(['b'])
  })

  it('nobody on either side is still "Nobody trusts it yet" with the invitation', () => {
    expect(cardAttesterLine(cardAttestationView([]))).toMatchObject({ kind: 'none', cta: true, claim: NOBODY_VOUCHES })
  })

  it('a context ranking prints the people against beside the people for, and never ranks by them', () => {
    const view = {
      agentScore: { status: 'ok', rows: [{ term_id: AGENT, label: 'Agent' }], truncated: false },
      cohort: { status: 'ok', agents: [] },
      attestations: new Map([[AGENT, sides(2, 1)]]),
    } as never
    const coding = contextSummaries(view)!.find((s) => s.context.termId === CODING.termId)!
    expect(coding.agents[0]).toMatchObject({ people: 2, against: 1 })
    expect(read('components/trust/ContextRanking.tsx')).toContain('twoSidesShort(a.people, a.against ?? 0)')
    expect(read('components/landing/TrustContexts.tsx')).toContain('twoSidesShort(a.people, a.against ?? 0)')
  })

  it('after a Redeem, "Now: …" names both sides', () => {
    expect(trustNowLine(2, 'Established', '4 s ago', 1)).toBe('Now: 2 people trust it · 1 person is against it · Established · read 4 s ago')
    expect(trustNowLine(1, 'Unverified', '4 s ago')).toBe('Now: 1 person trusts it · Unverified · read 4 s ago')
  })
})

describe('the people list: the side next to each name, and the day', () => {
  it('per trust context, earliest first, each with a place and the start of the position', () => {
    const s = statementSides(sides(3, 1), NOW)
    expect(s.trust).toHaveLength(1)
    expect(s.trust[0].label).toBe('AI / Coding')
    expect(s.trust[0].people.map((p) => [p.wallet, p.place, p.since, p.counts])).toEqual([
      [W(100), 1, OLD, true], [W(101), 2, OLD + DAY, true], [W(102), 3, OLD + 2 * DAY, true],
    ])
    expect(s.against[0].people.map((p) => [p.wallet, p.place, p.counts])).toEqual([[W(200), 1, true]])
    expect(s.bothSides).toEqual([])
  })

  it('7 days on both sides: a person against who is younger says from when, the same as for Trust', () => {
    const young = NOW - 2 * DAY
    const entries = aggregateAttestations([triple(CODING, [pos(W(1), KEPT, young)], [pos(W(2), KEPT, young)])])
    const s = statementSides(entries, NOW)
    expect(s.trust[0].people[0]).toMatchObject({ counts: false, countsFrom: young + 7 * DAY })
    expect(s.against[0].people[0]).toMatchObject({ counts: false, countsFrom: young + 7 * DAY })
  })

  it('under the dust floor: listed, never counted, no "counts from"', () => {
    const s = statementSides(aggregateAttestations([triple(CODING, [], [pos(W(2), E('0.001'))])]), NOW)
    expect(s.against[0].people[0]).toMatchObject({ belowFloor: true, counts: false })
    expect(s.against[0].people[0].countsFrom).toBeUndefined()
  })

  it('a start that could not be read: nobody on that side gets a place', () => {
    const s = statementSides(aggregateAttestations([triple(CODING, [pos(W(1)), pos(W(2), KEPT, null)])]), NOW)
    expect(s.trust[0].people.map((p) => p.place)).toEqual([null, null])
    expect(sinceLine(null, null)).toBe('since an unknown day')
  })

  it('one wallet, one side: a wallet on both sides is on neither list and is named with the rule', () => {
    const entries = aggregateAttestations([triple(CODING, [pos(W(1)), pos(W(9))], [pos(W(9)), pos(W(2))])])
    const s = statementSides(entries, NOW)
    expect(s.trust[0].people.map((p) => p.wallet)).toEqual([W(1)])
    expect(s.against[0].people.map((p) => p.wallet)).toEqual([W(2)])
    expect(s.bothSides).toEqual([{ wallet: W(9), domains: ['AI / Coding'] }])
    expect(summarizeAttesters(entries, NOW).map((a) => a.wallet)).toEqual([W(1)])
    expect(summarizeAgainst(entries, NOW).map((a) => a.wallet)).toEqual([W(2)])
    expect(cardAttestationView(entries)).toMatchObject({ attesters: 1, against: 1, bothSides: 1 })
    expect(bothSidesFor(['AI / Coding'])).toBe('on both sides for AI / Coding: not counted on either')
    expect(BOTH_SIDES_RULE).toMatch(/One wallet, one side/)
  })

  it('the words next to a name', () => {
    expect(SIDE_LABEL).toEqual({ trust: 'Trust', against: 'Against' })
    expect(SIDE_HEADING).toEqual({ trust: TRUST_MEANS, against: AGAINST_MEANS })
    expect(sinceLine(1, Date.UTC(2026, 11, 1))).toBe('1st · since Dec 1, 2026')
    expect(sinceLine(null, Date.UTC(2026, 11, 4))).toBe('since Dec 4, 2026')
  })

  it('drawn (Etap 12f, the People block): one group per trust context, Trust then Against in it, the side and the day by each name, and the both-sides line', async () => {
    const { PeopleBlock } = await import('@/components/trust/PeopleBlock')
    const entries = aggregateAttestations([
      triple(CODING, [pos(W(1), KEPT, Date.UTC(2026, 10, 1)), pos(W(9))], [pos(W(9)), pos(W(2), KEPT, NOW - DAY)]),
      triple(SOCIAL, [pos(W(3), KEPT, Date.UTC(2026, 10, 3))]),
    ])
    const count = { for: summarizeAttesters(entries, NOW).length, against: summarizeAgainst(entries, NOW).length }
    const html = renderToStaticMarkup(createElement(PeopleBlock, { sides: statementSides(entries, NOW), count }))
    // Etap 18: the answer first, then each person once; the groups are the row under them.
    expect(html).toContain('data-testid="people-line">2 people say it works. 1 says it didn’t.<')
    expect(html.match(/data-testid="who-person"/g)).toHaveLength(3)
    const groups = html.match(/data-testid="people-group" data-context="[^"]+"/g)
    expect(groups).toEqual(['data-testid="people-group" data-context="AI / Coding"', 'data-testid="people-group" data-context="Social"'])
    const coding = html.slice(html.indexOf('data-context="AI / Coding"'), html.indexOf('data-context="Social"'))
    expect(coding.indexOf('data-side="against"')).toBeGreaterThan(coding.indexOf('data-side="trust"'))
    expect(html).toContain('1st · since Nov 1, 2026')
    expect(html).toMatch(/data-testid="side-person" data-side="against" data-counts="false"/)
    expect(html).toContain('counts from Dec 15')
    expect(html).toContain('on both sides for AI / Coding: not counted on either')
    expect(html).toContain(BOTH_SIDES_RULE)
    // The amount: one small line per trust context, with its "?" (it never counts), never next to a name.
    expect(html.match(/data-testid="people-amount"/g)).toHaveLength(2)
    expect(coding).toMatch(/data-testid="people-amount"><span>Trust: [\d.]+ tTRUST put in · Against: [\d.]+ tTRUST put in<\/span><button[^>]*data-term="amount"/)
    for (const li of html.match(/<li[^>]*data-testid="side-person"[\s\S]*?<\/li>/g) ?? []) expect(li).not.toMatch(/tTRUST/)
    // No emoji: the context's line icon.
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u)
    // Nobody at all: the line says so, not a yes and not a no.
    const nobody = renderToStaticMarkup(createElement(PeopleBlock, { sides: statementSides([], NOW), count: { for: 0, against: 0 } }))
    expect(nobody).toContain('data-state="nobody"')
    expect(nobody).toContain('Nobody has said anything about this yet.')
    // A failed read is said as such, never "nobody".
    const unread = renderToStaticMarkup(createElement(PeopleBlock, { sides: null, count: null }))
    expect(unread).toContain('data-state="unread"')
    expect(unread).not.toContain('Nobody has said')
  })

  it('more than 5 people in one trust context: 5 names, then "Show all N"', async () => {
    const { PeopleBlock } = await import('@/components/trust/PeopleBlock')
    const entries = aggregateAttestations([triple(CODING, Array.from({ length: 7 }, (_, i) => pos(W(i + 1), KEPT, Date.UTC(2026, 10, i + 1))))])
    const html = renderToStaticMarkup(createElement(PeopleBlock, { sides: statementSides(entries, NOW), count: { for: 7, against: 0 } }))
    expect(html.match(/data-testid="side-person"/g)).toHaveLength(5)
    expect(html).toMatch(/data-testid="people-show-all">Show all 7</)
  })

  it('every surface draws the one block: the /check card, the agent page and the modal (AgentPeople)', () => {
    const card = read('components/check/CheckResultCard.tsx')
    expect(card).toMatch(/<PeopleBlock\s/)
    expect(card).not.toMatch(/WhoSaidWhat|card\.line\.claim/)
    // "Nobody has said anything" only when nobody is on either side.
    expect(card).toMatch(/const spoken = \(card\.attesters\?\.length \?\? 0\) > 0 \|\| \(card\.against\?\.length \?\? 0\) > 0/)
    expect(card).toMatch(/const silent = !!item && card\.attesters !== null && !spoken/)
    const agent = read('components/profile/AgentPeople.tsx')
    expect(agent).toContain('statementSides(read)')
    expect(agent).toContain('{ for: summarizeAttesters(read).length, against: summarizeAgainst(read).length }')
    expect(read('app/agents/[id]/agent-detail-client.tsx').match(/<AgentPeople /g)).toHaveLength(1) // one card for both tiers
    expect(read('app/agents/agents-client.tsx')).toMatch(/<AgentPeople\s/)
    for (const gone of ['components/trust/WhoSaidWhat.tsx', 'components/profile/AttestedDomains.tsx', 'components/attest/AttestEmptyState.tsx']) {
      expect(() => read(gone), gone).toThrow()
    }
  })
})

describe('an item: the card, the tile', () => {
  const item = itemOfAddress('github.com/intuition-box/ARP')
  const forItem = (f: number, a: number) => sides(f, a).map((e) => ({ ...e, agentId: item.atomId }))

  it('the card carries both sides and the list of people', () => {
    const card = itemCardOf(item, forItem(3, 2), true, { dataAgeSeconds: 1, dataReadAt: new Date(NOW).toISOString() })
    expect(card.attesters).toHaveLength(3)
    expect(card.against).toHaveLength(2)
    expect(card.sides!.against[0].people).toHaveLength(2)
    expect(card.line.claim).toBe('3 people trust it for AI / Coding · 2 people are against it')
    // A failed read: nothing about either side.
    const unread = itemCardOf(item, null, true, { dataAgeSeconds: 1, dataReadAt: '' })
    expect([unread.attesters, unread.against, unread.sides, unread.tier]).toEqual([null, null, null, null])
  })

  it('the tile: both sides on its line, Disputed said, and people only against is "spoken"', () => {
    const listed = (id: string, group: 'mcp' | null = 'mcp') => ({ id, address: `github.com/x/${id}`, kind: 'github-repo' as const, group: group as never, atom: true })
    const read: ItemsRead = {
      items: [listed('a'), listed('b'), listed('c')],
      attestations: { a: sides(3, 2), b: sides(0, 1) },
    }
    const tiles = itemTilesOf(read, NOW)
    expect(tiles[0]).toMatchObject({ people: 3, against: 2, againstCounted: 2, disputed: true, tier: 'unverified' })
    expect(tiles[1]).toMatchObject({ people: 0, against: 1, disputed: false })
    const { spoken, quiet } = itemSections(tiles)
    expect(spoken.map((t) => t.id)).toEqual(['a', 'b'])
    expect(quiet.map((t) => t.id)).toEqual(['c'])
    // The row says it (Etap 18): the card's own words, Disputed in the same sentence.
    expect(rowSays(tiles[0].people, tiles[0].against, tiles[0].disputed)).toBe('Disputed. 3 people say it works. 2 say it didn’t')
    expect(rowSays(tiles[1].people, tiles[1].against, tiles[1].disputed)).toBe('1 person says it didn’t work')
    const src = readFileSync(join(SRC, 'components/items/ItemTiles.tsx'), 'utf8')
    expect(src).toContain('people={{ for: tile.people, against: tile.against, contexts: tile.contexts, disputed: tile.disputed, onlyItsBuilder: onlyItsBuilder(tile) }}')
  })
})

describe('the badge and the link preview', () => {
  const READ_AT = '2026-12-09T12:00:00.000Z'
  const ok = (extra: Partial<Extract<BadgeState, { kind: 'ok' }>>): BadgeState => ({ kind: 'ok', tier: 'trusted', people: 3, readAt: READ_AT, ...extra })

  it('nobody against: the badge as it always was', () => {
    expect(badgeMessage(ok({}))).toBe('Established · 3 people trust it · as of 2026-12-09 12:00 UTC')
  })

  it('somebody against: said on the badge', () => {
    expect(badgeSides(3, 1)).toBe('3 trust it · 1 against')
    expect(badgeSides(1, 2)).toBe('1 trusts it · 2 against')
    expect(badgeSides(0, 1)).toBe('1 person is against it')
    expect(badgeMessage(ok({ against: 1 }))).toBe('Established · 3 trust it · 1 against · as of 2026-12-09 12:00 UTC')
  })

  it('Disputed: its own word and its own colour, never the tier it would have had', () => {
    const state = ok({ tier: 'unverified', against: 2, disputed: true })
    expect(badgeMessage(state)).toBe('Disputed · 3 trust it · 2 against · as of 2026-12-09 12:00 UTC')
    const svg = badgeSvg(state)
    expect(svg).toContain(`fill="${DISPUTED_COLOR}"`)
    expect(svg).toContain('Disputed')
    expect(svg).not.toContain('Unverified')
    expect(BADGE_NOTE).toMatch(/Disputed/)
  })

  it('the read behind the badge: nobody on either side invites; somebody against is never the invitation', () => {
    const src = read('lib/badge-data.ts')
    expect(src).toMatch(/card\.attesters\.length === 0 && card\.against\.length === 0\) return \{ kind: 'invite' \}/)
    expect(src).toMatch(/if \(!card\.against\) return \{ kind: 'unknown' \}/)
  })

  it('the link preview draws the tier\'s own display (Disputed when it is), and the card\'s two-sided line', () => {
    const og = read('app/check/[id]/og/route.tsx')
    expect(og).toContain('{card.tier.display.label}')
    expect(og).not.toMatch(/AGENT_TIER_DISPLAY\[/)
    expect(og).toContain('card.line.claim')
  })
})

describe('what stays where it was', () => {
  it('what a person can gain is in that person\'s own dialog and block only', () => {
    for (const f of ['components/trust/PeopleBlock.tsx', 'components/check/CheckResultCard.tsx', 'components/items/ItemTiles.tsx', 'components/profile/AgentPeople.tsx', 'lib/badge.ts']) {
      const src = read(f)
      expect(src, f).not.toMatch(/EarlyTrustLines|previewEarly|EARLY_RULE|EARLY_WHO_PAYS|ifYouRedeemNow|previewRedeem/)
    }
  })

  it('none of the words we do not use on these screens', () => {
    const strings = [peopleAgainst(2), twoSidesLine(1, ['Social'], 1), twoSidesShort(1, 1), badgeSides(1, 1), bothSidesFor(['Social']), BOTH_SIDES_RULE, BELOW_FLOOR, sinceLine(1, NOW), ...Object.values(SIDE_LABEL), ...Object.values(SIDE_HEADING)]
    for (const s of strings) for (const w of WORDS_NOT_ON_AGENT_SCREENS) expect(s.toLowerCase(), s).not.toContain(w.toLowerCase())
    const list = read('components/trust/PeopleBlock.tsx').toLowerCase()
    for (const w of WORDS_NOT_ON_AGENT_SCREENS) expect(list, w).not.toMatch(new RegExp(`\\b${w.toLowerCase()}\\b`))
  })
})
