/**
 * Etap 14c — "What we read about it" on the /check card: what it is (the address and the existing
 * detection), what it says it does (its declared category, with the source), and whether it is
 * already on Intuition (its atom). Read on the server beside the card; nobody can set any of it.
 *
 * Never read by the tier, the gate or the stats (category-never-counts.test.ts walks their imports).
 */

import type { CheckCard } from './check-agent'
import { kindOfItem, type ShownKind } from './shown-kind'
import { seedOfAddress } from './seed-items'
import { categoryOf, type CategoryView } from './item-category'
import { categoryOfAddress, categoryOfOasf } from './item-category-read'
import { loadErc8004Cohort } from './api-data'

export interface CheckRead {
  kind: ShownKind
  category: CategoryView
  /** The atom exists on Intuition: somebody has created it (an agent always has one). */
  atom: boolean
  /** Where its category was looked for: the address for a tool, skill or listed agent; null for a registry agent. */
  address: string | null
}

export async function checkReadOf(card: CheckCard): Promise<CheckRead> {
  if (card.origin === 'item' && card.item) {
    const seed = seedOfAddress(card.item.address)
    const group = seed?.group ?? null
    return {
      kind: kindOfItem({ kind: card.item.kind, group }),
      category: await categoryOfAddress(card.item.address, group),
      atom: card.item.atom,
      address: card.item.address,
    }
  }
  if (card.origin === 'erc8004') {
    // Its OASF data, as the cohort read it; a failed cohort read is "couldn't read", never none.
    const category = await loadErc8004Cohort().then(
      (c) => {
        const a = c.agents.find((x) => x.termId.toLowerCase() === card.id.toLowerCase())
        return a ? categoryOfOasf(a.declaredSkills, a.declaredDomains) : categoryOf('no-source')
      },
      () => categoryOf(null),
    )
    return { kind: 'agent', category, atom: true, address: null }
  }
  // An AgentScore agent registered here: no source we read says what it does.
  return { kind: 'agent', category: categoryOf('no-source'), atom: true, address: null }
}
