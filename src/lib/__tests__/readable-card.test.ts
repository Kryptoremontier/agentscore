/**
 * Etap 18 A: the card answers "Can I use this?" first.
 *
 *   - One main line of people and one small line, from the counts and the tier rule that were already there.
 *   - "0 of 3" is on no screen when somebody has spoken.
 *   - Each person once; the connected wallet first, marked "You".
 *   - A warning's heading says who warns, never a verdict of ours.
 *   - The rows stand in one order on /check, on an agent's page and in the modal.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { aggregateAttestations, type AttesterPosition } from '../attestation-reader'
import { agentTierOf, statementSides, summarizeAgainst, summarizeAttesters } from '../agent-profile'
import { standingOf, whoSpoke } from '../people-standing'
import { CARD_ROW, PEOPLE_UNREAD_MAIN, tierNote, tierProgress } from '../people-copy'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { PeopleBlock } from '@/components/trust/PeopleBlock'
import { warnsHeading } from '@/components/trust/RegistrySays'

vi.mock('@/components/shared/PersonName', () => ({ PersonName: ({ wallet }: { wallet: string }) => createElement('span', null, wallet.slice(-4)) }))

const ctx = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!
const CODING = ctx('AI / Coding'), SOCIAL = ctx('Social')
const W = (n: number) => `0x${String(n).padStart(40, '0')}`
const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 30, 12)
const KEPT = 39_600_000_000_000_000n
const pos = (n: number, daysAgo = 30, putInWei = KEPT): AttesterPosition => ({ wallet: W(n), shares: putInWei, putInWei, since: NOW - daysAgo * DAY })
const said = (support: AttesterPosition[], oppose: AttesterPosition[] = [], domain = CODING) =>
  ({ tripleId: `t-${domain.label}`, agentId: '0x' + 'e4'.repeat(32), agentName: 'A', domainTermId: domain.termId, supportPositions: support, opposePositions: oppose })

vi.useFakeTimers({ now: NOW, toFake: ['Date'] })

function standing(...triples: ReturnType<typeof said>[]) {
  const entries = aggregateAttestations(triples)
  return standingOf(statementSides(entries, NOW), { for: summarizeAttesters(entries, NOW).length, against: summarizeAgainst(entries, NOW).length }, agentTierOf(entries), 'Not a yes and not a no.')
}

describe('one main line, one small line', () => {
  it('one person, inside the first 7 days: since when they count and what Established takes', () => {
    expect(standing(said([pos(1, 1)]))).toEqual({ state: 'some', main: '1 person says it works.', small: 'Counts from Jan 5. It takes 2 people for Established.' })
  })
  it('one counted and one waiting: both are in the main line, and the small one says who waits', () => {
    const s = standing(said([pos(1), pos(2, 0)]))
    expect(s.main).toBe('2 people say it works.')
    expect(s.small).toMatch(/^1 counts from Jan 6\./)
  })
  it('against, both sides and Disputed say it in the same way', () => {
    expect(standing(said([], [pos(1)])).main).toBe('1 person says it didn’t work.')
    expect(standing(said([pos(1), pos(2), pos(3)], [pos(4)])).main).toBe('3 people say it works. 1 says it didn’t.')
    const disputed = standing(said([pos(1), pos(2), pos(3)], [pos(4), pos(5)]))
    expect(disputed.main).toBe('Disputed. 3 people say it works. 2 say it didn’t.')
    expect(disputed.small).toContain('2 of 5 people who count are against it.')
    expect(standing(said([pos(9)], [pos(9)])).main).toBe('1 person is on both sides.')
  })
  it('only people against: nothing about a rung to climb', () => {
    expect(standing(said([], [pos(1)])).small).not.toMatch(/Established|Verified/)
  })
  it('nobody and a failed read are two different things', () => {
    expect(standing()).toEqual({ state: 'nobody', main: 'Nobody has said anything about this yet.', small: 'Not a yes and not a no.' })
    expect(standingOf(null, null, null).main).toBe(PEOPLE_UNREAD_MAIN)
    expect(standingOf(null, null, null).state).toBe('unread')
  })
  it('"0 of 3" is never said', () => {
    const cases = [said([pos(1, 1)]), said([pos(1), pos(2, 0)]), said([], [pos(1)]), said([pos(1)], [pos(2)]), said([pos(1), pos(2), pos(3)], [pos(4), pos(5)])]
    for (const c of cases) {
      const s = standing(c)
      expect(`${s.main} ${s.small}`).not.toMatch(/\b0 (of|people|person)\b|\d of 3/)
      expect(tierNote(agentTierOf(aggregateAttestations([c])), 3) ?? '').not.toMatch(/\b0 of\b/)
    }
    expect(tierProgress(0, 3)).toBe('3 people needed to verify')
  })
})

describe('the short list', () => {
  const entries = aggregateAttestations([said([pos(1, 20), pos(2, 10)], [pos(3, 15)]), said([pos(2, 9)], [], SOCIAL)])
  it('each wallet once with every context it named; for, then against', () => {
    expect(whoSpoke(statementSides(entries, NOW))).toEqual([
      { wallet: W(1), trust: ['AI / Coding'], against: [] },
      { wallet: W(2), trust: ['AI / Coding', 'Social'], against: [] },
      { wallet: W(3), trust: [], against: ['AI / Coding'] },
    ])
  })
  it('the connected wallet stands first, in any letter case, and only it is marked "You"', () => {
    const you = W(3).toUpperCase().replace('0X', '0x')
    expect(whoSpoke(statementSides(entries, NOW), you)[0].wallet).toBe(W(3))
    const html = renderToStaticMarkup(createElement(PeopleBlock, { sides: statementSides(entries, NOW), count: { for: 2, against: 1 }, you }))
    expect(html.match(/data-testid="you-mark"/g)).toHaveLength(1)
    expect(html.indexOf('data-you="true"')).toBeLessThan(html.indexOf(`data-wallet="${W(1)}"`))
  })
  it('no amount and no day in it: those are the row under it', () => {
    const html = renderToStaticMarkup(createElement(PeopleBlock, { sides: statementSides(entries, NOW), count: { for: 2, against: 1 }, more: false }))
    expect(html).not.toMatch(/tTRUST|since |1st/)
  })
})

describe('a warning says who warns', () => {
  it('the source, never a verdict', () => {
    const w = (kind: string) => warnsHeading({ kind, text: 'x' } as never, 'npm')
    expect(w('deprecated')).toBe('npm warns about this.')
    expect(w('hold')).toBe('npm warns about this.')
    expect(w('advisory')).toBe('OSV warns about this.')
    expect(w('archived')).toBe('GitHub warns about this.')
    expect(w('new')).toBe('npm says this is new.')
    for (const k of ['deprecated', 'advisory', 'archived', 'repository', 'new']) expect(w(k)).not.toMatch(/\b(safe|unsafe|dangerous|do not use|avoid)\b/i)
  })
})

describe('the same order on every card', () => {
  const code = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8')
  const order = (src: string, names: string[]) => {
    const at = names.map((n) => src.indexOf(n))
    expect(at.every((i) => i >= 0), names.filter((_, i) => at[i] < 0).join(', ')).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
  }
  it('/check: a warning, the people, then the rows in the brief\'s order', () => {
    const card = code('components/check/CheckResultCard.tsx')
    order(card.slice(card.indexOf('return (\n    <article')), ['<RegistryWarns', '<PeopleBlock', '<CardRows', 'CARD_ROW.registry', 'runsOnRow(', 'reportsRow(usage)', 'CARD_ROW.events', 'CARD_ROW.builder', 'CARD_ROW.wrong'])
  })
  it('an agent\'s page and the modal: the people, then the same rows', () => {
    const rows = ['<AgentPeople', '<CardRows', '<YourTrust', 'CARD_ROW.about', 'CARD_ROW.events', 'CARD_ROW.problems', 'CARD_ROW.backing', 'CARD_ROW.details', 'CARD_ROW.builder', 'CARD_ROW.wrong']
    const page = code('app/agents/[id]/agent-detail-client.tsx')
    order(page.slice(page.indexOf('data-testid="agent-card"')), rows)
    const modal = code('app/agents/agents-client.tsx')
    order(modal.slice(modal.indexOf('data-testid="agent-modal-card"')), rows)
  })
  it('the rows have the brief\'s names', () => {
    expect([CARD_ROW.registry, CARD_ROW.runsOn, CARD_ROW.reports, CARD_ROW.events, CARD_ROW.builder, CARD_ROW.wrong]).toEqual([
      'What its registry says', 'What it runs on', 'Reports from agents', 'Every event so far', 'Built it? Link and badge', 'Something is wrong here',
    ])
  })
  it('the pages of a card are drawn in four sizes', () => {
    for (const f of ['app/check/page.tsx', 'app/check/[id]/page.tsx', 'app/agents/[id]/agent-detail-client.tsx', 'app/agents/agents-client.tsx']) expect(code(f), f).toContain('four-sizes')
  })
})
