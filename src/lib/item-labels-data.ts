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
import { categoriesOfItems, categoryOfOasf, loadDeclaredWords, refKey } from './item-category-read'
import { parseItemAddress } from './item-address'
import type { DeclaredWords } from './item-category'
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

/**
 * What each listed item says about itself, as read (`?words=1`): its address, its seed group, and the
 * source's words (null = that read failed; `no-source` = an address with nothing we read, a website).
 * For builders checking a category, and for the coverage count of the Etap 14c report.
 */
export async function readDeclared(): Promise<Record<string, { address: string; group: string | null; read: DeclaredWords | null | 'no-source' }>> {
  const items = await loadItems()
  const out: Record<string, { address: string; group: string | null; read: DeclaredWords | null | 'no-source' }> = {}
  await Promise.all(items.items.map(async (i) => {
    const parsed = parseItemAddress(i.address)
    const ref = parsed.status === 'item' ? parsed.item.existence : null
    const read = ref ? await loadDeclaredWords(refKey(ref)).catch(() => null) : 'no-source' as const
    out[i.id.toLowerCase()] = { address: i.address, group: i.group ?? null, read }
  }))
  return out
}
