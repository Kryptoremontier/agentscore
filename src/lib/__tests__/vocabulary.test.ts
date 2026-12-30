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
    for (const f of ['components/attest/AttestButton.tsx', 'components/attest/EarlyTrust.tsx', 'components/attest/AttestCost.tsx', 'components/attest/AttestStickyBar.tsx', 'components/trust/YourTrust.tsx']) {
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

/**
 * Etap 12f — the People block, the seals, the bar at the bottom and trust over time: the new strings,
 * and the words the brief names for screens (outside the developer docs and the Archive): one word for
 * one thing. "attester", "stake", "signal" and "vouch" are the code's and the API's, never a screen's.
 */
describe('the new strings of Etap 12f', () => {
  const SCREEN_WORDS = /\b(attesters?|stak(e|es|ed|ing)|signals?|vouch(es|ed|ing)?)\b/i
  const strings = [
    copy.PEOPLE_HEADING, copy.peopleBlockLine(0, 0), copy.peopleBlockLine(1, 0), copy.peopleBlockLine(3, 1), copy.peopleBlockLine(0, 2),
    copy.peopleBlockLine(0, 0, 1), copy.putInLine('0.0307', null), copy.putInLine(null, '0.0100'), copy.putInLine('0.0307', '0.0100'),
    copy.showAllPeople(7), copy.SHOW_FEWER_PEOPLE, copy.mapAsk('react'), copy.SEAL_OPEN, copy.OVER_TIME_EVERY,
    copy.EXPLAINERS.amount.label, copy.EXPLAINERS.amount.text, copy.EXPLAINERS.seat.label, copy.EXPLAINERS.seat.text,
    copy.BACKING_SHARES, copy.BACKING_WALLETS, copy.backersCountLine(1, 1), copy.backersCountLine(3, 12), copy.backersCountLine(null, null),
  ]

  it('say what the brief says', () => {
    expect(copy.PEOPLE_HEADING).toBe('People')
    expect(copy.peopleBlockLine(1, 0)).toBe('1 person trusts it · no one is against it')
    expect(copy.peopleBlockLine(3, 1)).toBe('3 people trust it · 1 person is against it')
    expect(copy.peopleBlockLine(0, 0)).toBe('Nobody has said anything about this yet.')
    expect(copy.peopleBlockLine(0, 2)).toBe('No one trusts it · 2 people are against it')
    expect(copy.putInLine('0.0307', null)).toBe('0.0307 tTRUST put in')
    expect(copy.putInLine('0.0307', '0.0100')).toBe('Trust: 0.0307 tTRUST put in · Against: 0.0100 tTRUST put in')
    expect(copy.showAllPeople(7)).toBe('Show all 7')
    expect(copy.mapAsk('react')).toBe('Used react? Did it work?')
    expect(copy.SEAL_OPEN).toBe('Open seat')
    expect(copy.OVER_TIME_EVERY).toBe('Every trust event so far')
    expect(copy.EXPLAINERS.amount.text).toMatch(/^No: people count, not tTRUST\./)
    expect(copy.EXPLAINERS.seat.text).toMatch(/Established.*Verified/)
  })

  it('none of the words on no agent screen, and none of the code\'s words for a person or a deposit', () => {
    for (const t of strings) {
      expect(t, t).not.toMatch(banned)
      expect(t, t).not.toMatch(SCREEN_WORDS)
    }
  })

  it('nor in the components that draw them', () => {
    for (const f of ['components/trust/PeopleBlock.tsx', 'components/profile/AgentPeople.tsx', 'components/agents/SealRow.tsx', 'components/attest/AttestStickyBar.tsx', 'components/trust/TrustOverTimeCard.tsx', 'lib/people-block.ts', 'components/profile/BackersList.tsx']) {
      const strings = code(f).match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|>[^<>{}]+</g) ?? []
      const hits = strings.filter((t) => banned.test(t) || SCREEN_WORDS.test(t))
      expect(hits, f).toEqual([])
    }
  })
})

/**
 * Etap 12f consistency pass: the menu pages' agent surfaces (the /agents list and modal, a trust
 * context's page) and the timeline the modal draws say "Shares", "Wallets", "Backers", "position",
 * never "Stakes", "Stakers", "staker", "profiles · signals".
 */
describe('the consistency pass of Etap 12f', () => {
  it('the backing lines speak of shares, wallets and backers', () => {
    expect(copy.backersCountLine(1, 1)).toBe('1 wallet · 1 deposit or redemption')
    expect(copy.backersCountLine(3, 12)).toBe('3 wallets · 12 deposits and redemptions')
    expect(copy.backersCountLine(null, 4)).toBe('— · 4 deposits and redemptions')
  })

  it('no stake word is printed on the list, the modal, a trust context or the timeline', () => {
    const texts = (f: string) => code(f).match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|>[^<>{}]+</g) ?? []
    const STAKE_ON_SCREEN = /\bstak(e|es|er|ers)\b|\bsignals?\b/i
    for (const f of ['app/agents/agents-client.tsx', 'app/archive/topics/topics-client.tsx']) {
      const hits = texts(f).filter((t) => /^>[^()=;]+<$/.test(t) && STAKE_ON_SCREEN.test(t)) // JSX text, not generics
      expect(hits, f).toEqual([])
    }
    expect(code('app/agents/agents-client.tsx')).not.toMatch(/'Stakers'|\bStakes:|\bStakers:/)
    expect(code('app/archive/topics/topics-client.tsx')).not.toMatch(/'staker'/)
    expect(code('lib/trust-timeline.ts')).not.toMatch(/A new staker/)
  })

  it('people who trust it are drawn once: the backers file draws backers only', () => {
    expect(code('components/profile/BackersList.tsx')).not.toMatch(/PEOPLE_WHO_VOUCH|AttestersList/)
    expect(code('app/agents/agents-client.tsx')).not.toMatch(/AttestersList/)
  })

  it('the fixed bars at the bottom and the side are opaque', () => {
    for (const f of ['components/layout/MobileNav.tsx', 'components/layout/Sidebar.tsx']) {
      expect(code(f), f).not.toMatch(/rgba\(8,8,14,0\.97\)/)
      expect(code(f), f).toMatch(/background: '#08080E'/)
    }
  })
})
