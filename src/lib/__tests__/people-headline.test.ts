/** Etap 12 — the headline is people (thesis §6 P4): the fields, the order, mostTrusted. */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { peopleFieldsOf, sortByPeople, mostTrustedOf, compareByPeople } from '../people-headline'

const row = (id: string, pf: number | null, pa = 0, pendingFor = 0) => ({
  id, name: id, trustTier: 'unverified' as const,
  ...(pf === null ? { people: null, peoplePending: null } : { people: { for: pf, against: pa }, peoplePending: { for: pendingFor, against: 0 } }),
})

describe('people per side', () => {
  it('the tier rule\'s own counts; unread is null on both, never 0', () => {
    expect(peopleFieldsOf({ attesters: 3, against: 1, attestersPending: 2, againstPending: 0 })).toEqual({ people: { for: 3, against: 1 }, peoplePending: { for: 2, against: 0 } })
    expect(peopleFieldsOf(null)).toEqual({ people: null, peoplePending: null })
  })
})

describe('the people order', () => {
  it('people for, most first; then people against, fewest first; then the people still waiting; then the caller\'s order', () => {
    const rows = [row('a', 1, 0), row('b', 3, 2), row('c', 3, 0), row('d', 0, 0, 2), row('e', 0, 0), row('f', 1, 0)]
    expect(sortByPeople(rows).map((r) => r.id)).toEqual(['c', 'b', 'a', 'f', 'd', 'e'])
  })
  it('an unread row goes after every read one (unknown is not "nobody")', () => {
    expect(sortByPeople([row('x', null), row('y', 0)]).map((r) => r.id)).toEqual(['y', 'x'])
    expect(compareByPeople(row('x', null), row('z', null))).toBe(0)
  })
  it('money is not a key: nothing in the order reads a score or an amount', () => {
    const src = readFileSync(join(__dirname, '..', 'people-headline.ts'), 'utf8')
    const body = src.slice(src.indexOf('export function compareByPeople'), src.indexOf('export function sortByPeople'))
    expect(body).not.toMatch(/score|stake|wei|tTrust|backing/i)
  })
})

describe('mostTrusted', () => {
  it('the first in the people order with somebody for it', () => {
    expect(mostTrustedOf([row('a', 1, 0), row('b', 2, 1)])).toEqual({ id: 'b', name: 'b', peopleFor: 2, peopleAgainst: 1, tier: 'unverified' })
  })
  it('null when nobody counts for anything (nobody has spoken, only people against, or only people still waiting)', () => {
    expect(mostTrustedOf([])).toBeNull()
    expect(mostTrustedOf([row('a', 0, 0), row('b', 0, 2), row('c', 0, 0, 3)])).toBeNull()
    expect(mostTrustedOf([row('a', null)])).toBeNull()
  })
})
