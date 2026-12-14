/**
 * Etap 12g, the four design decisions the owner took on 2026-12-13 (docs/BACKLOG.md, Etap 12f's list):
 *  1. the top header has an opaque ground, like the bottom nav and the sidebar;
 *  2. the modal's backing panels are neutral: green and red mean only Trust and Against;
 *  3. /domains shows a backing score as a plain muted number, never green to red;
 *  4. the search (⌘K) shows people next to a name, by the People block's reader, never a backing score.
 * The evaluator tier colours on /docs stay (the owner's decision). UI only: no number, rule or field changes.
 * The harness checks what the browser paints (tests/e2e/side-colours.ts); these read the sources.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { searchPeopleLine, SEARCH_NOBODY, peopleBlockLine } from '../people-copy'
import { fetchSearchPeople, searchPeopleOf, searchPeopleText } from '../search-people'
import { summarizeAttesters, summarizeAgainst } from '../agent-profile'
import { BACKING_SHADE } from '../backing-colors'
import { SIDE_COLOR } from '../people-block'
import type { AttestedEntry } from '../attestation-reader'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
/** Source without comments and imports. */
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/import[\s\S]*?from '[^']+'/g, '')

/** Every green and red these surfaces used before Etap 12g (the side pair and the old backing pairs). */
const GREEN_OR_RED = /#34a872|#c45454|#cd5c5c|#2d7a5f|#8b3a3a|#1a7f54|#166a45|#5ab8a0|#b91c1c|#2ECC71|#EF6B6B|#EF4444|#10b981|#34d399|#ef4444|emerald-|text-red-|text-green-|bg-green-|bg-red-/i

describe('1. the top header is opaque (Etap 12g)', () => {
  it('one solid ground, the same as the bottom nav and the sidebar, scrolled or not', () => {
    const nav = code('components/layout/Navbar.tsx')
    expect(nav).toMatch(/background: '#08080E'/)
    expect(nav).not.toMatch(/bg-transparent/)
    expect(nav).not.toMatch(/bg-\[#0F1113\]\/85|backdrop-blur/)
    for (const f of ['components/layout/MobileNav.tsx', 'components/layout/Sidebar.tsx']) expect(code(f), f).toMatch(/background: '#08080E'/)
  })
})

describe('2. backing is neutral in the modal (Etap 12g)', () => {
  it('the modal, the backers list and the timeline use no green and no red', () => {
    for (const f of ['app/agents/agents-client.tsx', 'components/profile/BackersList.tsx', 'components/agents/TrustTimeline.tsx']) {
      expect(code(f).match(GREEN_OR_RED), f).toBeNull()
    }
  })

  it('the two backing shades are greys, and neither is a side colour', () => {
    for (const shade of Object.values(BACKING_SHADE)) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(shade.slice(i, i + 2), 16))
      expect(Math.max(r, g, b) - Math.min(r, g, b), shade).toBeLessThan(24)
      expect(Object.values(SIDE_COLOR)).not.toContain(shade)
    }
    expect(BACKING_SHADE.support).not.toBe(BACKING_SHADE.oppose)
  })

  it('the side colours are drawn only by the side words, each marked for the harness', () => {
    for (const f of ['components/trust/PeopleBlock.tsx', 'components/attest/AttestButton.tsx']) {
      expect(read(f), f).toMatch(/data-side-word/)
    }
    expect(read('components/trust/PeopleBlock.tsx')).toMatch(/data-testid="side-label" data-side-word/)
  })
})

describe('3. /archive/topics (was /domains): a backing score is a plain muted number (Etap 12g)', () => {
  it('no green-to-red scale, no score bar, one muted colour', () => {
    const d = code('app/archive/topics/topics-client.tsx')
    expect(d.match(GREEN_OR_RED)).toBeNull()
    expect(d).not.toMatch(/function scoreColor|function levelColor/)
    expect(d).toMatch(/const BACKING_NUMBER = '#7A838D'/)
    expect(d.match(/data-testid="backing-number"/g)).toHaveLength(2)
  })
})

describe('4. the search shows people next to a name (Etap 12g)', () => {
  it('the wording: one person, people with people against, nobody', () => {
    expect(searchPeopleLine(1, 0)).toBe('1 person trusts it')
    expect(searchPeopleLine(3, 1)).toBe('3 people trust it · 1 against')
    expect(searchPeopleLine(0, 0)).toBe('Nobody has said anything yet')
    expect(searchPeopleLine(0, 0)).toBe(SEARCH_NOBODY)
    expect(searchPeopleLine(0, 2)).toBe('No one trusts it · 2 against')
    // A wallet on both sides only: what the People block says, not "nobody".
    expect(searchPeopleLine(0, 0, 1)).toBe(peopleBlockLine(0, 0, 1))
  })

  const stake = (wallet: string, days: number) => ({ wallet, shares: 10n ** 16n, putInWei: 10n ** 16n, since: Date.now() - days * 86_400_000 })
  const entry = (id: string, forW: Array<[string, number]>, againstW: Array<[string, number]> = []) => ({
    agentId: id, agentName: id, domain: { slug: 'ai-coding', label: 'AI / Coding' },
    attesterStakes: forW.map(([w, d]) => stake(w, d)), againstStakes: againstW.map(([w, d]) => stake(w, d)), bothSides: [],
  }) as unknown as AttestedEntry

  it('the counts are the People block\'s: summarizeAttesters and summarizeAgainst, everyone live (pending included)', () => {
    const entries = [entry('a', [['0x1', 30], ['0x2', 1], ['0x3', 9]], [['0x9', 20]])]
    const p = searchPeopleOf(entries)
    expect(p).toEqual({ for: summarizeAttesters(entries).length, against: summarizeAgainst(entries).length, bothSides: 0 })
    expect(searchPeopleText(p)).toBe('3 people trust it · 1 against')
  })

  it('one read for every row; a failed read gives no line, never a zero', async () => {
    let calls = 0
    const ok = await fetchSearchPeople(['a', 'b'], async (ids) => {
      calls++
      return new Map(ids.map((id) => [id, id === 'a' ? [entry('a', [['0x1', 30]])] : []]))
    })
    expect(calls).toBe(1)
    expect(searchPeopleText(ok!.get('a'))).toBe('1 person trusts it')
    expect(searchPeopleText(ok!.get('b'))).toBe('Nobody has said anything yet')

    const failed = await fetchSearchPeople(['a'], async () => { throw new Error('indexer 503') })
    expect(failed).toBeNull()
    expect(searchPeopleText(null)).toBeNull()
    expect(searchPeopleText(undefined)).toBeNull()
  })

  it('the search draws no backing score and reads people with the People block\'s reader', () => {
    const s = code('components/shared/SearchModal.tsx')
    expect(s).not.toMatch(/itemScore|positions_aggregate|sum \{ shares \}|font-mono font-bold/)
    expect(s.match(GREEN_OR_RED)).toBeNull()
    expect(read('components/shared/SearchModal.tsx')).toMatch(/from '@\/lib\/search-people'/)
    expect(read('lib/search-people.ts')).toMatch(/fetchAttestationsForSubjects/)
    expect(read('lib/search-people.ts')).toMatch(/summarizeAttesters, summarizeAgainst/)
  })
})
