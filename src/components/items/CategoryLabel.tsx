'use client'

/**
 * "What it does" on a card (Etap 14c): the category it declares (lib/item-category.ts), small and
 * neutral. Never a colour of a side, never a rating. A failed read says so ("Couldn't read its
 * category"), never "Other"; a source that says nothing is "No category declared".
 *
 * With `explain`, a "?" says where the category comes from and that people's trust does not depend
 * on it (the /check card). On the list's cards it is plain text with the same words as its title: a
 * card is one link, and a button inside a link is not one.
 */

import { InfoPopover } from '@/components/shared/Explainer'
import type { CategoryView } from '@/lib/item-category'
import {
  CATEGORY_NAMES, CATEGORY_NONE, CATEGORY_UNREAD, CATEGORY_EXPLAINER_LABEL, CATEGORY_NONE_EXPLAINER, CATEGORY_UNREAD_EXPLAINER,
  HOW_MORE, categoryExplainer,
} from '@/lib/people-copy'

export function categoryText(view: CategoryView): string {
  return view.status === 'declared' ? CATEGORY_NAMES[view.category] : view.status === 'none' ? CATEGORY_NONE : CATEGORY_UNREAD
}

export function categoryNote(view: CategoryView): string {
  if (view.status !== 'declared') return view.status === 'none' ? CATEGORY_NONE_EXPLAINER : CATEGORY_UNREAD_EXPLAINER
  // Our label for a seed: the "?" adds what its makers declare, when that maps (Etap 14d).
  const theirs = view.theirs ? { name: CATEGORY_NAMES[view.theirs.category], source: view.theirs.source } : null
  return categoryExplainer(view.source, theirs, view.theirs?.category === view.category)
}

export function CategoryLabel({ view, explain = false, inRow = false, className = '' }: {
  /** On a row (Etap 18): after other words, in the same line of text. The dot stays with the words before it. */
  inRow?: boolean
  /** undefined = the labels are still on their way: nothing is drawn yet. */
  view: CategoryView | undefined
  explain?: boolean
  className?: string
}) {
  if (!view) return <span className={`inline-block h-[1em] ${className}`} data-testid="category-label" data-status="loading" aria-hidden />
  const declared = view.status === 'declared'
  return (
    <span className={`${inRow ? '' : 'inline-flex items-center gap-1'} ${className}`}>
      {inRow && '\u00a0· '}
      <span
        className={declared ? 'text-[#B5BDC6]' : `text-[#7A838D] ${inRow ? '' : 'italic'}`}
        data-testid="category-label"
        data-status={view.status}
        data-category={declared ? view.category : undefined}
        data-source={declared ? view.source : undefined}
        title={explain ? undefined : categoryNote(view)}
      >
        {categoryText(view)}
      </span>
      {explain && (
        <InfoPopover
          label={CATEGORY_EXPLAINER_LABEL}
          button="?"
          testId="category-explainer"
          buttonClassName="relative z-10 inline-flex items-center justify-center w-4 h-4 flex-shrink-0 rounded-full border border-[#C8963C]/40 text-[#C8963C] text-[10px] font-bold leading-none align-middle hover:bg-[#C8963C]/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
        >
          {categoryNote(view)}
          <a href="/how#labels" className="mt-2 block text-[#C8963C] underline underline-offset-2 hover:text-[#E8B84B]" data-testid="explainer-how">
            {HOW_MORE} →
          </a>
        </InfoPopover>
      )}
    </span>
  )
}
