/**
 * Etap 10a — the vocabulary (docs/NEW_CORE_PLAN.md §2, the owner's decision): Intuition's words
 * where it has one, written once in people-copy.ts; and the words that are on no agent screen.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import * as copy from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
/** Source without comments and imports. */
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/import[\s\S]*?from '[^']+'/g, '')

/** Each word with its endings: stake / stakes / staked / staking, sell / sells / selling, … */
const banned = new RegExp(copy.WORDS_NOT_ON_AGENT_SCREENS.map((w) => {
  const stem = w.replace(' ', '\\s+')
  return /e$/.test(w) ? `\\b${stem.slice(0, -1)}(e|es|ed|ing)\\b` : `\\b${stem}(s|ed|ing)?\\b`
}).join('|'), 'i')

describe('the words', () => {
  it('Intuition\'s, each written once', () => {
    expect(copy.WORDS).toEqual({
      trust: 'Trust', against: 'Against', redeem: 'Redeem', trustContext: 'trust context',
      yourEarlyTrust: 'Your early Trust', rewardsOfBeingEarly: 'Rewards of being early',
    })
    expect(copy.VOUCH_SHORT).toBe('Trust')
    expect(copy.REDEEM).toBe('Redeem')
    expect(copy.REDEEM_HELPER).toBe('Take your trust back at any time.')
    expect(copy.YOUR_TRUST_HEADING).toBe('Your early Trust')
    expect(copy.EARLY_RULE.startsWith('Rewards of being early: ')).toBe(true)
    expect(copy.trustContexts(2)).toBe('2 trust contexts')
    expect(copy.EARLY_WHO_PAYS).toBe('A gain is paid from the deposits of people who came later; when early people redeem, later positions are worth less.')
  })
  it('the list of words on no agent screen is the plan\'s', () => {
    expect([...copy.WORDS_NOT_ON_AGENT_SCREENS]).toEqual(['stake', 'sell', 'buy', 'bonding curve', 'market', 'investment', 'returns', 'profit', 'yield', 'APY'])
    for (const w of ['stake', 'staked', 'staking', 'Stake (tTRUST)', 'sell', 'bonding  curve', 'markets', 'APY']) expect(w, w).toMatch(banned)
    for (const w of ['stakeWei', 'attesterStakes', 'INVALID_STAKE', 'buyer', 'remarketing']) expect(w, w).not.toMatch(banned)
  })
})

describe('none of them is in the copy', () => {
  it('every string and every function of people-copy.ts', () => {
    const hits: string[] = []
    for (const [name, value] of Object.entries(copy)) {
      if (name === 'WORDS_NOT_ON_AGENT_SCREENS') continue
      let text: string
      try {
        text = typeof value === 'function' ? String((value as (...a: unknown[]) => unknown)(1, 2, 3, 4)) : typeof value === 'string' ? value : JSON.stringify(value)
      } catch { continue } // a function that needs a real argument is read below, from the source
      if (banned.test(text)) hits.push(`${name}: ${text}`)
    }
    expect(hits).toEqual([])
    // …and the template strings in the source, whatever their arguments.
    const strings = code('lib/people-copy.ts').replace(/WORDS_NOT_ON_AGENT_SCREENS = \[[^\]]*\]/, '').match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g) ?? []
    expect(strings.length).toBeGreaterThan(150)
    expect(strings.filter((s) => banned.test(s))).toEqual([])
  })
  it('nor in the trust dialog, "Your early Trust", or the messages of the write path', () => {
    for (const f of ['components/attest/AttestButton.tsx', 'components/attest/EarlyTrust.tsx', 'components/attest/AttestCost.tsx', 'components/attest/AttestEmptyState.tsx', 'components/attest/AttestStickyBar.tsx', 'components/trust/YourTrust.tsx']) {
      const hit = code(f).match(banned)
      expect(hit && `${f}: "${hit[0]}"`, f).toBeNull()
    }
    // lib/attest-service.ts: its comments speak the protocol's language; what a person can read comes from the copy.
    const service = code('lib/attest-service.ts')
    expect((service.match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g) ?? []).filter((s) => /\s/.test(s) && banned.test(s))).toEqual([])
    expect(service).toMatch(/new AttestError\('INSUFFICIENT_FUNDS', TRUST_NO_FUNDS\)/)
    expect(service).toMatch(/new AttestError\('INVALID_STAKE', TRUST_AMOUNT_INVALID\)/)
  })
  it('the fee row names no percentage: the fee is read from the contract', () => {
    expect(copy.COST_ROW.percentageFee).toBe('Percentage fee')
    expect(read('components/attest/AttestButton.tsx')).not.toMatch(/2\.5\s?%/)
  })
})
