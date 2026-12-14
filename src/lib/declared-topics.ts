/**
 * Declared topics (Etap 14 Run B): what an agent says about itself. Two older sources, one list:
 * - the free-text objects of its older "is skilled in" / "isTrustedFor" triples (the topics the stats
 *   field `domains` counts; the REST detail's `skillBreakdown` names them), and
 * - an ERC-8004 agent's own `has category` declarations, mapped to our buckets (lib/oasf-domain-map.ts).
 * Nobody trusts anything for a declared topic, and none changes a count, a tier or the gate (no rule
 * imports this file). Shown small, under Details on an agent's page. Pure.
 */

import { declaredDomainsView } from './oasf-domain-map'

export type DeclaredTopicsView =
  | { kind: 'unread' }
  | { kind: 'none' }
  | { kind: 'topics'; topics: string[] }

/**
 * One list, in read order, each topic once (letter case folded). `null` on either side = that read
 * failed: the list says so rather than showing part of it as the whole; `undefined` = no such source.
 */
export function declaredTopicsOf(input: {
  categories?: readonly string[] | null
  skills?: readonly string[] | null
}): DeclaredTopicsView {
  if (input.categories === null || input.skills === null) return { kind: 'unread' }
  const fromCategories = (() => {
    const v = declaredDomainsView(input.categories)
    return v.kind === 'buckets' ? v.buckets : []
  })()
  const seen = new Set<string>()
  const topics: string[] = []
  for (const t of [...(input.skills ?? []), ...fromCategories]) {
    const name = t.trim()
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    topics.push(name)
  }
  return topics.length ? { kind: 'topics', topics } : { kind: 'none' }
}
