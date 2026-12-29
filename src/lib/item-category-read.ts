/**
 * The reads behind a category (Etap 14c): what a thing says about itself, asked ONLY of fixed hosts —
 * the GitHub API, the npm registry, PyPI — with a path built from name parts that already passed
 * lib/item-address.ts's patterns. An address a person typed is never fetched (SSRF): a website, an MCP
 * server URL or a Docker image has no source here. The mapping is pure: lib/item-category.ts.
 *
 * The requests themselves are lib/registry-docs.ts's (Etap 17): one document per source, read once
 * and shared with the registry's facts, cached 24 h at most, and a failed read is never stored (the
 * card says "couldn't read its category").
 */

import { parseItemAddress, type ItemExistenceRef } from './item-address'
import { categoryOf, type CategoryView, type DeclaredWords } from './item-category'
import { ourCategoryOf } from './seed-items'
import { loadRegistryDoc, readRegistryDoc, refKey, refOfKey, REGISTRY_HOSTS, resetGithubPauseForTests, type FetchLike, type RegistryDoc } from './registry-docs'

export { refKey, resetGithubPauseForTests }

/** The only hosts a category is read from: the registries' own (lib/registry-docs.ts makes every request). */
export const CATEGORY_HOSTS = REGISTRY_HOSTS

/** What a registry's document declares. Nothing there (404) declares nothing. */
const wordsOf = (doc: RegistryDoc): DeclaredWords => ({ source: doc.source, words: doc.found ? doc.words : [] })

/** One source's words. Throws when the read failed or the name is not one we ask about. */
export async function readDeclaredWords(ref: ItemExistenceRef, fetchImpl: FetchLike = fetch, now: () => number = Date.now): Promise<DeclaredWords> {
  return wordsOf(await readRegistryDoc(ref, fetchImpl, now))
}

/**
 * One source's words, from the registry's document (Etap 17: read once, shared with the registry's
 * facts): 24 h at most, kept in the snapshot store. A failed read throws and is never stored.
 */
export async function loadDeclaredWords(key: string): Promise<DeclaredWords> {
  refOfKey(key)
  return wordsOf(await loadRegistryDoc(key))
}

/**
 * The category of a thing named by its address. Never throws: a failed read is `unread`. Our own
 * label is looked up here, by the address, in the seed file and nowhere else (Etap 14d): a caller
 * cannot hand one in, so nothing outside the seed list ever gets it.
 */
export async function categoryOfAddress(address: string): Promise<CategoryView> {
  const parsed = parseItemAddress(address)
  const ref = parsed.status === 'item' ? parsed.item.existence : null
  const ours = ourCategoryOf(address)
  if (!ref) return categoryOf('no-source', ours)
  try {
    return categoryOf(await loadDeclaredWords(refKey(ref)), ours)
  } catch {
    return categoryOf(null, ours)
  }
}

/** Every listed item's category, by its id (lowercased). Each read on its own: one failure is one `unread`. */
export async function categoriesOfItems(items: ReadonlyArray<{ id: string; address: string }>): Promise<Record<string, CategoryView>> {
  const out: Record<string, CategoryView> = {}
  await Promise.all(items.map(async (i) => { out[i.id.toLowerCase()] = await categoryOfAddress(i.address) }))
  return out
}

/**
 * Tags an ERC-8004 registration carries beside its OASF skills that say how to trust or pay it, not
 * what it does: the three trust models of the ERC-8004 spec (`supportedTrust`) and the x402 flag
 * (`x402support`). Read on the 2026-12-15 cohort (e.g. Clawnch: crypto-economic, reputation,
 * tee-attestation, x402). Left out of the category, whole tags only.
 */
export const ERC8004_NOT_WHAT_IT_DOES: readonly string[] = ['reputation', 'crypto-economic', 'tee-attestation', 'x402']

/** An ERC-8004 agent's category from its OASF data (`has tag` skills, `has category` domains); null = that read failed. */
export function categoryOfOasf(declaredSkills: readonly string[] | null, declaredDomains: readonly string[] | null): CategoryView {
  if (declaredSkills === null || declaredDomains === null) return categoryOf(null)
  const said = [...declaredSkills, ...declaredDomains].filter((w) => !ERC8004_NOT_WHAT_IT_DOES.includes(w.trim().toLowerCase()))
  return categoryOf({ source: 'oasf', words: said })
}
