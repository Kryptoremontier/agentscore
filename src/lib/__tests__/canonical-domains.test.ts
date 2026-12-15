import { describe, it, expect } from 'vitest'
import { stringToHex, type Hex } from 'viem'
import { calculateAtomId } from '@0xintuition/sdk'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN, hasDisplayName } from '../canonical-domains'

/**
 * Deterministic-mint proof: atom term_id is derived purely from the data
 * bytes, so hash(payload) MUST equal the registry termId for every entry.
 * If any of these fail, create-if-missing on testnet would mint a STRAY atom
 * instead of the canonical one — this suite is the pre-flight check.
 */
describe('canonical-domains registry — payload → term_id determinism', () => {
  it('every bucket payload hashes to its registry term_id', () => {
    for (const d of CANONICAL_DOMAINS_REGISTRY) {
      const computed = calculateAtomId(stringToHex(d.payload) as Hex)
      expect(computed, d.label).toBe(d.termId)
    }
  })

  it('the is-skilled-in predicate payload hashes to its term_id', () => {
    const computed = calculateAtomId(stringToHex(IS_SKILLED_IN.payload) as Hex)
    expect(computed).toBe(IS_SKILLED_IN.termId)
  })

  it('has unique term_ids, labels and on-chain labels', () => {
    const n = CANONICAL_DOMAINS_REGISTRY.length
    expect(n).toBe(12)
    expect(new Set(CANONICAL_DOMAINS_REGISTRY.map(d => d.termId)).size).toBe(n)
    expect(new Set(CANONICAL_DOMAINS_REGISTRY.map(d => d.label)).size).toBe(n)
    expect(new Set(CANONICAL_DOMAINS_REGISTRY.map(d => d.onChainLabel.toLowerCase())).size).toBe(n)
  })

  it('a context with a display name: the payload is the atom\'s own label, never the name shown', () => {
    const renamed = CANONICAL_DOMAINS_REGISTRY.filter(hasDisplayName)
    expect(renamed.map(d => d.label)).toEqual(['Design / Creative', 'Payments / Commerce', 'Infrastructure / Data', 'Automation / Browser'])
    for (const d of renamed) {
      expect(d.payload, d.label).toBe(d.onChainLabel)
      expect(d.payload).not.toBe(d.label)
    }
  })

  it('no shown name is another entry\'s on-chain label (a name means one context)', () => {
    const shown = new Map(CANONICAL_DOMAINS_REGISTRY.map(d => [d.label.toLowerCase(), d.termId]))
    for (const d of CANONICAL_DOMAINS_REGISTRY) {
      const other = shown.get(d.onChainLabel.toLowerCase())
      if (other) expect(other, d.onChainLabel).toBe(d.termId)
    }
  })
})
