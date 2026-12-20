import { describe, it, expect } from 'vitest'
import { stringToHex, type Hex } from 'viem'
import { calculateAtomId } from '@0xintuition/sdk'
import { atomIdOfUri } from '../item-address'
import { CANONICAL_DOMAINS_REGISTRY, FORMER_CONTEXT_ATOMS, IS_SKILLED_IN } from '../canonical-domains'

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

  it('Etap 14l: every context is named by its atom\'s label; the four keep their plain word as a former name only', () => {
    for (const d of CANONICAL_DOMAINS_REGISTRY) expect(d.onChainLabel, d.label).toBe(d.label)
    const four = CANONICAL_DOMAINS_REGISTRY.filter(d => d.formerNames?.length)
    expect(four.map(d => [d.label, d.formerNames])).toEqual([
      ['Design / Creative', ['design']], ['Payments / Commerce', ['payment']], ['Infrastructure / Data', ['infrastructure']], ['Automation / Browser', ['automation']],
    ])
    for (const d of four) expect(d.payload, d.label).toMatch(/^ipfs:\/\/bafkrei[a-z2-7]{52}$/)
    // The plain-word atoms are listed apart, each its own word, and none is a registry id any more.
    expect(FORMER_CONTEXT_ATOMS.map(f => [f.word, f.now])).toEqual(four.map(d => [d.formerNames![0], d.label]))
    for (const f of FORMER_CONTEXT_ATOMS) {
      expect(atomIdOfUri(f.word), f.word).toBe(f.termId)
      expect(CANONICAL_DOMAINS_REGISTRY.some(d => d.termId === f.termId)).toBe(false)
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
