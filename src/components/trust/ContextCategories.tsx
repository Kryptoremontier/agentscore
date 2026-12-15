'use client'

/**
 * Etap 14c — one context's list, broken down by what its agents, tools and skills say they do (their
 * declared categories, GET /api/items/labels). A small muted line: it never orders, filters or counts
 * anybody. A card not read is counted under "Couldn't read its category", never under a category;
 * the labels not read at all say so in one line.
 */

import { useLabels } from '@/lib/use-labels'
import { categoryIn } from '@/lib/item-category'
import { groupByCategory } from '@/lib/browse'
import { CATEGORY_NAMES, CONTEXT_BY_CATEGORY, CONTEXT_BY_CATEGORY_UNREAD, BE_FIRST_NONE, BE_FIRST_UNREAD } from '@/lib/people-copy'

export function ContextCategories({ ids, className = '' }: { ids: readonly string[]; className?: string }) {
  const labels = useLabels()
  if (ids.length === 0) return null
  // Still on its way: the line keeps its place, empty (no spinner, no "loading" word).
  if (labels === undefined) return <p className={`min-h-[1.25rem] ${className}`} data-testid="context-categories" data-state="loading" aria-hidden />
  if (labels === null) return <p className={`text-xs text-[#7A838D] ${className}`} data-testid="context-categories" data-state="unread">{CONTEXT_BY_CATEGORY_UNREAD}</p>
  const groups = groupByCategory(ids.map((id) => ({ category: categoryIn(labels, id) })))
  const name = (key: string) => key === 'none' ? BE_FIRST_NONE : key === 'unread' ? BE_FIRST_UNREAD : CATEGORY_NAMES[key as keyof typeof CATEGORY_NAMES]
  return (
    <p className={`text-xs text-[#7A838D] ${className}`} data-testid="context-categories" data-state="ok">
      {CONTEXT_BY_CATEGORY}:{' '}
      {groups.map((g, i) => (
        <span key={g.key} data-category={g.key} data-count={g.cards.length}>
          {i > 0 && ' · '}
          <span className="text-[#B5BDC6]">{name(g.key)}</span> {g.cards.length}
        </span>
      ))}
    </p>
  )
}
