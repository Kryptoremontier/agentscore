/**
 * Browse three ways (Etap 14c): the list's three filters and its ready-made lists. Pure: no I/O.
 *
 * - **What it is** (`?kind=`): agent, tool or skill (lib/shown-kind.ts).
 * - **What it does** (`?category=`): the category it declares (lib/item-category.ts). A card whose
 *   category could not be read, or that declares none, is under no category: it is never put in one.
 * - **Trusted for** (`?context=`): a trust context somebody trusts it for (people's statements).
 * Filters combine (AND). A ready-made list (`?list=`) is one more rule over live data, with its own
 * order; "Most trusted for <context>" is the context filter with the people order.
 *
 * Nothing here counts anyone: the tier, the gate and the stats never import this file.
 */

import { CATEGORY_IDS, isCategoryId, type CategoryId, type CategoryView } from './item-category'
import { parseKindFilter, type KindFilter, type ShownKind } from './shown-kind'
import { TRUST_CONTEXTS, contextBySlug, type TrustContext } from './trust-contexts'

/** A ready-made list: each a rule over live data, none editorial. */
export type ListPresetId = 'spoken' | 'new' | 'disputed' | 'first'
export const LIST_PRESET_IDS: readonly ListPresetId[] = ['spoken', 'new', 'disputed', 'first']

/** "New here": the first statement still standing is at most this many days old. */
export const NEW_HERE_DAYS = 14

export interface BrowseFilters {
  kind: KindFilter
  category: CategoryId | 'all'
  /** A trust context's slug, or all. */
  context: string | 'all'
  list: ListPresetId | null
}

export const NO_FILTERS: BrowseFilters = { kind: 'all', category: 'all', context: 'all', list: null }

export function parseBrowse(params: { get(name: string): string | null }): BrowseFilters {
  const category = (params.get('category') ?? '').trim().toLowerCase()
  const context = contextBySlug((params.get('context') ?? '').trim().toLowerCase())
  const list = (params.get('list') ?? '').trim().toLowerCase()
  return {
    kind: parseKindFilter(params.get('kind')),
    category: isCategoryId(category) ? category : 'all',
    context: context ? context.slug : 'all',
    list: (LIST_PRESET_IDS as readonly string[]).includes(list) ? (list as ListPresetId) : null,
  }
}

/** Any filter or list chosen (the kind included). */
export const isFiltered = (f: BrowseFilters) => f.kind !== 'all' || f.category !== 'all' || f.context !== 'all' || f.list !== null

/**
 * The URL for a change of filters, from the current query: each set, or removed at all; `open`
 * dropped (a filter changes only with the modal closed). `sort` set when given.
 */
export function browseSearch(current: string, patch: Partial<BrowseFilters> & { sort?: string | null }): string {
  const params = new URLSearchParams(current)
  params.delete('open')
  const set = (key: string, value: string | null | undefined, empty: string) => {
    if (value === undefined) return
    if (value === null || value === empty) params.delete(key)
    else params.set(key, value)
  }
  set('kind', patch.kind, 'all')
  set('category', patch.category, 'all')
  set('context', patch.context, 'all')
  set('list', patch.list, '')
  if (patch.sort !== undefined) set('sort', patch.sort, '')
  const out = params.toString()
  return out ? `?${out}` : ''
}

/** One card as the filters see it. */
export interface BrowseCard {
  kind: ShownKind
  category: CategoryView
  /** The trust contexts somebody trusts it for (labels). */
  contexts: readonly string[]
  /** People for and against, live (display counts). */
  people: number
  against: number
  disputed: boolean
  /** Epoch ms: the first and the newest statement still standing (either side); null = none, or not read. */
  firstSaidAt: number | null
  lastSaidAt: number | null
}

const contextLabel = (slug: string) => TRUST_CONTEXTS.find((c) => c.slug === slug)?.label ?? null
const spoken = (c: Pick<BrowseCard, 'people' | 'against'>) => c.people > 0 || c.against > 0

/** Does a ready-made list's rule keep this card? */
export function inList(card: BrowseCard, list: ListPresetId | null, now: number = Date.now()): boolean {
  switch (list) {
    case null: return true
    case 'spoken': return spoken(card)
    case 'new': return card.firstSaidAt != null && now - card.firstSaidAt <= NEW_HERE_DAYS * 86_400_000
    case 'disputed': return card.disputed
    case 'first': return !spoken(card)
  }
}

/** Does every chosen filter keep this card? `skip` leaves one filter out (for that row's counts). */
export function matchesBrowse(card: BrowseCard, f: BrowseFilters, now: number = Date.now(), skip?: 'kind' | 'category' | 'context'): boolean {
  if (skip !== 'kind' && f.kind !== 'all' && card.kind !== f.kind) return false
  if (skip !== 'category' && f.category !== 'all' && !(card.category.status === 'declared' && card.category.category === f.category)) return false
  if (skip !== 'context' && f.context !== 'all') {
    const label = contextLabel(f.context)
    if (!label || !card.contexts.includes(label)) return false
  }
  return inList(card, f.list, now)
}

/**
 * "What it does": the categories that have at least one card under the other filters, each with how
 * many cards it would show (the fixed list's order). A chosen category stays, even at 0.
 */
export function categoryRow(cards: readonly BrowseCard[], f: BrowseFilters, now: number = Date.now()): Array<{ id: CategoryId; count: number }> {
  const counts = new Map<CategoryId, number>()
  for (const c of cards) {
    if (c.category.status !== 'declared' || !matchesBrowse(c, f, now, 'category')) continue
    counts.set(c.category.category, (counts.get(c.category.category) ?? 0) + 1)
  }
  return CATEGORY_IDS.filter((id) => (counts.get(id) ?? 0) > 0 || f.category === id).map((id) => ({ id, count: counts.get(id) ?? 0 }))
}

/**
 * "Trusted for": the trust contexts somebody trusts something for, each with how many cards it would
 * show under the other filters (the registry's order). A chosen context stays, even at 0.
 */
export function contextRow(cards: readonly BrowseCard[], f: BrowseFilters, now: number = Date.now()): Array<{ context: TrustContext; count: number }> {
  const withPeople = new Set(cards.flatMap((c) => c.contexts))
  return TRUST_CONTEXTS
    .filter((ctx) => withPeople.has(ctx.label) || f.context === ctx.slug)
    .map((ctx) => ({ context: ctx, count: cards.filter((c) => c.contexts.includes(ctx.label) && matchesBrowse(c, f, now, 'context')).length }))
}

/** "What it is": how many cards each kind would show under the other filters. */
export function kindCounts(cards: readonly BrowseCard[], f: BrowseFilters, now: number = Date.now()): Record<ShownKind, number> {
  const out: Record<ShownKind, number> = { agent: 0, tool: 0, skill: 0 }
  for (const c of cards) if (matchesBrowse(c, f, now, 'kind')) out[c.kind]++
  return out
}

/** The list's orders for cards: people (most for, then fewest against), newest statement, name. */
export type CardSort = 'people' | 'statement' | 'name'

export function compareCards<C extends Pick<BrowseCard, 'people' | 'against' | 'lastSaidAt'> & { name: string }>(a: C, b: C, sort: CardSort): number {
  const byName = a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
  if (sort === 'name') return byName
  if (sort === 'statement') {
    const x = a.lastSaidAt ?? -Infinity
    const y = b.lastSaidAt ?? -Infinity
    return y - x || b.people - a.people || byName
  }
  return b.people - a.people || a.against - b.against || byName
}

/** "Be the first", grouped by category: the fixed list's order, then none declared, then not read. */
export function groupByCategory<C extends Pick<BrowseCard, 'category'>>(cards: readonly C[]): Array<{ key: CategoryId | 'none' | 'unread'; cards: C[] }> {
  const keyOf = (c: C): CategoryId | 'none' | 'unread' => c.category.status === 'declared' ? c.category.category : c.category.status
  const keys: Array<CategoryId | 'none' | 'unread'> = [...CATEGORY_IDS, 'none', 'unread']
  return keys.map((key) => ({ key, cards: cards.filter((c) => keyOf(c) === key) })).filter((g) => g.cards.length > 0)
}

/** The ready-made lists to offer: "Most trusted for <context>" per context with people; "Disputed" only when something is. */
export interface PresetChip {
  id: ListPresetId | `context:${string}`
  /** The query it sets (filters and order). */
  patch: Partial<BrowseFilters> & { sort?: string | null }
}

export function presetChips(cards: readonly BrowseCard[]): PresetChip[] {
  const contexts = TRUST_CONTEXTS.filter((ctx) => cards.some((c) => c.contexts.includes(ctx.label)))
  const reset = { kind: 'all' as const, category: 'all' as const, context: 'all' }
  return [
    { id: 'spoken', patch: { ...reset, list: 'spoken', sort: 'vouched' } },
    ...contexts.map((ctx): PresetChip => ({ id: `context:${ctx.slug}`, patch: { ...reset, context: ctx.slug, list: null, sort: 'vouched' } })),
    { id: 'new', patch: { ...reset, list: 'new', sort: 'statement' } },
    ...(cards.some((c) => c.disputed) ? [{ id: 'disputed', patch: { ...reset, list: 'disputed', sort: 'vouched' } } as PresetChip] : []),
    { id: 'first', patch: { ...reset, list: 'first', sort: 'name' } },
  ]
}

/** Is this chip the view now? */
export function chipActive(chip: PresetChip, f: BrowseFilters): boolean {
  if (chip.id.startsWith('context:')) return f.list === null && f.kind === 'all' && f.category === 'all' && f.context === chip.id.slice('context:'.length)
  return f.list === chip.id && f.kind === 'all' && f.category === 'all' && f.context === 'all'
}
