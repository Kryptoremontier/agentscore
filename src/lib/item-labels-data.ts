/**
 * Etap 14c — what each card says it does (GET /api/items/labels): every listed item (its own source,
 * cached per source), and the ERC-8004 agents whose OASF data maps to a category or could not be read.
 * Its own route, never a part of the list's answer: the list never waits on GitHub. Throws when the
 * items or the cohort read fails: then every card reads "couldn't read its category".
 *
 * Its own module, so the stats, the tier and the gate never reach the category through
 * agents-page-data.ts (category-never-counts.test.ts walks the imports).
 */

import { loadErc8004Cohort } from './api-data'
import { loadItems } from './agents-page-data'
import { categoriesOfItems, categoryOfOasf } from './item-category-read'
import { encodeCategory, type CategoryWire } from './item-category'

export async function readLabels(): Promise<Record<string, CategoryWire>> {
  const [items, cohort] = await Promise.all([loadItems(), loadErc8004Cohort()])
  const byItem = await categoriesOfItems(items.items)
  const out: Record<string, CategoryWire> = {}
  for (const a of cohort.agents) {
    const view = categoryOfOasf(a.declaredSkills, a.declaredDomains)
    if (view.status !== 'none') out[a.termId.toLowerCase()] = encodeCategory(view)
  }
  for (const [id, view] of Object.entries(byItem)) out[id] = encodeCategory(view)
  return out
}
