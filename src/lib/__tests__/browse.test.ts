/**
 * Etap 14c — browse three ways: the filters combine, each row counts under the others, the
 * ready-made lists are rules over live data (none editorial), and every choice lives in the URL.
 */

import { describe, it, expect } from 'vitest'
import {
  parseBrowse, browseSearch, matchesBrowse, categoryRow, contextRow, kindCounts, compareCards, groupByCategory,
  presetChips, chipActive, inList, isFiltered, NO_FILTERS, NEW_HERE_DAYS, type BrowseCard, type BrowseFilters,
} from '../browse'
import { TRUST_CONTEXTS } from '../trust-contexts'
import { READY_LIST } from '../people-copy'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 15)
const [CODING, SOCIAL] = [TRUST_CONTEXTS[0], TRUST_CONTEXTS.find((c) => c.label !== TRUST_CONTEXTS[0].label)!]

const card = (over: Partial<BrowseCard>): BrowseCard => ({
  kind: 'tool', category: { status: 'none' }, contexts: [], people: 0, against: 0, disputed: false, firstSaidAt: null, lastSaidAt: null, ...over,
})
const CARDS: BrowseCard[] = [
  card({ kind: 'agent', category: { status: 'declared', category: 'coding', source: 'list', words: [] }, contexts: [CODING.label], people: 3, firstSaidAt: NOW - 40 * DAY, lastSaidAt: NOW - 2 * DAY }),
  card({ kind: 'tool', category: { status: 'declared', category: 'data', source: 'github', words: ['sql'] }, contexts: [CODING.label, SOCIAL.label], people: 1, firstSaidAt: NOW - 3 * DAY, lastSaidAt: NOW - 3 * DAY }),
  card({ kind: 'tool', category: { status: 'declared', category: 'coding', source: 'npm', words: ['cli'] }, people: 2, against: 2, disputed: true, contexts: [SOCIAL.label], firstSaidAt: NOW - 20 * DAY, lastSaidAt: NOW - DAY }),
  card({ kind: 'skill', category: { status: 'unread' } }),
  card({ kind: 'tool', category: { status: 'none' } }),
]
const f = (over: Partial<BrowseFilters>): BrowseFilters => ({ ...NO_FILTERS, ...over })

describe('the filters', () => {
  it('read from the URL; anything unknown is "all"', () => {
    const q = (s: string) => parseBrowse(new URLSearchParams(s))
    expect(q('kind=tool&category=data&context=' + CODING.slug + '&list=new')).toEqual({ kind: 'tool', category: 'data', context: CODING.slug, list: 'new' })
    expect(q('kind=robot&category=other&context=nowhere&list=best')).toEqual(NO_FILTERS)
    expect(q('category=CODING').category).toBe('coding')
  })
  it('written to the URL: set or removed; open dropped; the rest kept', () => {
    expect(browseSearch('?origin=all&open=0x1', { category: 'data', context: CODING.slug })).toBe(`?origin=all&category=data&context=${CODING.slug}`)
    expect(browseSearch('?category=data&list=new', { category: 'all', list: null })).toBe('')
    expect(browseSearch('', { list: 'first', sort: 'name' })).toBe('?list=first&sort=name')
  })
  it('combine (AND)', () => {
    const shown = (x: BrowseFilters) => CARDS.filter((c) => matchesBrowse(c, x, NOW)).length
    expect(shown(NO_FILTERS)).toBe(5)
    expect(shown(f({ kind: 'tool' }))).toBe(3)
    expect(shown(f({ kind: 'tool', category: 'coding' }))).toBe(1)
    expect(shown(f({ category: 'coding', context: CODING.slug }))).toBe(1)
    expect(shown(f({ kind: 'tool', category: 'data', context: SOCIAL.slug }))).toBe(1)
    expect(shown(f({ kind: 'skill', category: 'coding' }))).toBe(0)
    expect(isFiltered(NO_FILTERS)).toBe(false)
    expect(isFiltered(f({ list: 'spoken' }))).toBe(true)
  })
  it('a card whose category was not read, or that declares none, is under no category', () => {
    for (const c of ['coding', 'data', 'web'] as const) {
      expect(matchesBrowse(CARDS[3], f({ category: c }), NOW)).toBe(false)
      expect(matchesBrowse(CARDS[4], f({ category: c }), NOW)).toBe(false)
    }
  })
})

describe('each row counts under the other choices', () => {
  it('What it does: only categories with a card, counted under the kind and context chosen', () => {
    expect(categoryRow(CARDS, NO_FILTERS, NOW)).toEqual([{ id: 'coding', count: 2 }, { id: 'data', count: 1 }])
    expect(categoryRow(CARDS, f({ kind: 'tool' }), NOW)).toEqual([{ id: 'coding', count: 1 }, { id: 'data', count: 1 }])
    // the chosen one stays at 0
    expect(categoryRow(CARDS, f({ kind: 'skill', category: 'web' }), NOW)).toEqual([{ id: 'web', count: 0 }])
  })
  it('Trusted for: only contexts somebody trusts something for', () => {
    expect(contextRow(CARDS, NO_FILTERS, NOW).map((r) => [r.context.slug, r.count])).toEqual(
      TRUST_CONTEXTS.filter((c) => c === CODING || c === SOCIAL).map((c) => [c.slug, c === CODING ? 2 : 2]),
    )
    expect(contextRow(CARDS, f({ category: 'data' }), NOW).map((r) => r.count)).toEqual(TRUST_CONTEXTS.filter((c) => c === CODING || c === SOCIAL).map(() => 1))
  })
  it('What it is: per kind, under the others', () => {
    expect(kindCounts(CARDS, NO_FILTERS, NOW)).toEqual({ agent: 1, tool: 3, skill: 1 })
    expect(kindCounts(CARDS, f({ category: 'coding' }), NOW)).toEqual({ agent: 1, tool: 1, skill: 0 })
  })
})

describe('the orders', () => {
  const named = CARDS.map((c, i) => ({ ...c, name: ['Delta', 'alpha', 'Charlie', 'bravo', 'Echo'][i] }))
  it('people: most for, then fewest against, then the name', () => {
    expect([...named].sort((a, b) => compareCards(a, b, 'people')).map((c) => c.name)).toEqual(['Delta', 'Charlie', 'alpha', 'bravo', 'Echo'])
  })
  it('newest statement: newest first, nothing said last', () => {
    expect([...named].sort((a, b) => compareCards(a, b, 'statement')).map((c) => c.name)).toEqual(['Charlie', 'Delta', 'alpha', 'bravo', 'Echo'])
  })
  it('name: A to Z, case folded', () => {
    expect([...named].sort((a, b) => compareCards(a, b, 'name')).map((c) => c.name)).toEqual(['alpha', 'bravo', 'Charlie', 'Delta', 'Echo'])
  })
})

describe('the ready-made lists, each a rule', () => {
  it('People have spoken: someone said something (either side)', () => {
    expect(CARDS.map((c) => inList(c, 'spoken', NOW))).toEqual([true, true, true, false, false])
  })
  it(`New here: the first statement still standing is at most ${NEW_HERE_DAYS} days old`, () => {
    expect(NEW_HERE_DAYS).toBe(14)
    expect(CARDS.map((c) => inList(c, 'new', NOW))).toEqual([false, true, false, false, false])
    expect(inList(card({ firstSaidAt: NOW - 14 * DAY }), 'new', NOW)).toBe(true)
    expect(inList(card({ firstSaidAt: NOW - 14 * DAY - 1 }), 'new', NOW)).toBe(false)
    expect(READY_LIST.new.rule(NEW_HERE_DAYS)).toContain('14 days')
  })
  it('Disputed: the tier rule\'s own flag, and offered only when something is', () => {
    expect(CARDS.map((c) => inList(c, 'disputed', NOW))).toEqual([false, false, true, false, false])
    expect(presetChips(CARDS).map((c) => c.id)).toContain('disputed')
    expect(presetChips(CARDS.filter((c) => !c.disputed)).map((c) => c.id)).not.toContain('disputed')
  })
  it('Be the first: nobody has spoken, grouped by category (the list\'s order, then none, then not read)', () => {
    expect(CARDS.map((c) => inList(c, 'first', NOW))).toEqual([false, false, false, true, true])
    const groups = groupByCategory([...CARDS].reverse())
    expect(groups.map((g) => g.key)).toEqual(['coding', 'data', 'none', 'unread'])
  })
  it('Most trusted for <context>: one per context with people, the context filter in the people order', () => {
    const chips = presetChips(CARDS)
    expect(chips.map((c) => c.id)).toEqual(['spoken', ...TRUST_CONTEXTS.filter((c) => c === CODING || c === SOCIAL).map((c) => `context:${c.slug}`), 'new', 'disputed', 'first'])
    const ctx = chips.find((c) => c.id === `context:${CODING.slug}`)!
    expect(ctx.patch).toEqual({ kind: 'all', category: 'all', context: CODING.slug, list: null, sort: 'vouched' })
    expect(chipActive(ctx, f({ context: CODING.slug }))).toBe(true)
    expect(chipActive(ctx, f({ context: CODING.slug, kind: 'tool' }))).toBe(false)
  })
  it('each list sets its order, and a list clears the other filters (a shareable address)', () => {
    const patch = (id: string) => presetChips(CARDS).find((c) => c.id === id)!.patch
    expect(patch('spoken').sort).toBe('vouched')
    expect(patch('new').sort).toBe('statement')
    expect(patch('first').sort).toBe('name')
    expect(browseSearch('?kind=tool&category=data', patch('new'))).toBe('?list=new&sort=statement')
  })
})
