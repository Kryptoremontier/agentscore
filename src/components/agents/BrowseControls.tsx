'use client'

/**
 * Browse three ways (Etap 14c): the ready-made lists, then three labelled rows on desktop — What it
 * is · What it does · Trusted for — and the same rows in one sheet on a phone. Every choice lives in
 * the address (lib/browse.ts browseSearch), so a view can be shared. Counts are how many cards a chip
 * would show under the other choices; the header's counts stay the full totals.
 */

import { useEffect, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import {
  categoryRow, contextRow, kindCounts, presetChips, chipActive, isFiltered, NEW_HERE_DAYS,
  type BrowseCard, type BrowseFilters, type PresetChip,
} from '@/lib/browse'
import { KIND_FILTERS } from '@/lib/shown-kind'
import { CATEGORY_NAMES, KIND_FILTER_LABEL, LABEL_NAMES, BROWSE_ANY, browseFiltersButton, browseShowButton, BROWSE_CLEAR,
  BROWSE_CATEGORIES_LOADING, BROWSE_CATEGORIES_UNREAD, BROWSE_NO_CONTEXT_YET, READY_LISTS_LABEL, READY_LIST, readyListContext } from '@/lib/people-copy'
import { TRUST_CONTEXTS } from '@/lib/trust-contexts'
import { ContextIcon } from '@/components/trust/ContextIcon'

type Patch = Partial<BrowseFilters> & { sort?: string | null }

const chipClass = (active: boolean) =>
  `inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-all border ${
    active ? 'bg-[#1E2229] text-[#C8963C] border-[#C8963C]/50' : 'text-[#B5BDC6] border-white/[0.08] hover:text-white hover:bg-[#1E2229]'
  }`

function chipWords(chip: PresetChip): { label: string; rule: string } {
  if (chip.id.startsWith('context:')) {
    const ctx = TRUST_CONTEXTS.find((c) => c.slug === chip.id.slice('context:'.length))
    return readyListContext(ctx?.label ?? '')
  }
  const id = chip.id as keyof typeof READY_LIST
  const r = READY_LIST[id]
  return { label: r.label, rule: typeof r.rule === 'function' ? r.rule(NEW_HERE_DAYS) : r.rule }
}

/** The ready-made lists: each a preset of filters and order, with its rule in one line. */
export function ReadyLists({ cards, filters, onChoose }: { cards: readonly BrowseCard[]; filters: BrowseFilters; onChoose: (patch: Patch) => void }) {
  const chips = presetChips(cards)
  return (
    <nav aria-label={READY_LISTS_LABEL} className="mb-4" data-testid="ready-lists">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#7A838D]">{READY_LISTS_LABEL}</p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {chips.map((chip) => {
          const active = chipActive(chip, filters)
          const { label, rule } = chipWords(chip)
          return (
            <li key={chip.id}>
              <button
                type="button"
                onClick={() => onChoose(active ? { kind: 'all', category: 'all', context: 'all', list: null, sort: null } : chip.patch)}
                aria-pressed={active}
                className={`w-full h-full text-left rounded-xl border px-3 py-2 transition-all ${
                  active ? 'bg-[#1E2229] border-[#C8963C]/50' : 'bg-white/[0.03] border-white/[0.08] hover:bg-[#1E2229]'
                }`}
                data-testid="ready-list"
                data-list={chip.id}
              >
                <span className={`block text-sm font-medium ${active ? 'text-[#C8963C]' : 'text-white'}`}>{label}</span>
                <span className="block text-xs text-[#7A838D] leading-snug" data-testid="ready-list-rule">{rule}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The three rows. `labels`: undefined while the categories load, null when they could not be read. */
function Rows({ cards, filters, labelsState, onChoose }: {
  cards: readonly BrowseCard[]
  filters: BrowseFilters
  labelsState: 'loading' | 'unread' | 'ok'
  onChoose: (patch: Patch) => void
}) {
  const kinds = kindCounts(cards, filters)
  const categories = labelsState === 'ok' ? categoryRow(cards, filters) : []
  const contexts = contextRow(cards, filters)
  const row = (name: string, testId: string, children: React.ReactNode) => (
    <div className="flex flex-col sm:flex-row sm:items-start gap-2" data-testid={testId} role="group" aria-label={name}>
      <p className="sm:w-28 sm:pt-2 flex-shrink-0 text-xs font-semibold text-[#7A838D]">{name}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
  return (
    <div className="space-y-3">
      {row(LABEL_NAMES.kind, 'browse-kind', KIND_FILTERS.map((k) => (
        <button key={k} type="button" aria-pressed={filters.kind === k} onClick={() => onChoose({ kind: k })} className={chipClass(filters.kind === k)} data-kind={k} data-testid="browse-chip">
          {KIND_FILTER_LABEL[k]}
          {k !== 'all' && <span className="tabular-nums text-[#7A838D]">{kinds[k]}</span>}
        </button>
      )))}
      {row(LABEL_NAMES.category, 'browse-category', (
        <>
          <button type="button" aria-pressed={filters.category === 'all'} onClick={() => onChoose({ category: 'all' })} className={chipClass(filters.category === 'all')} data-category="all" data-testid="browse-chip">{BROWSE_ANY}</button>
          {labelsState === 'loading' && <span className="self-center text-xs text-[#7A838D]" data-testid="browse-category-loading">{BROWSE_CATEGORIES_LOADING}</span>}
          {labelsState === 'unread' && <span className="self-center text-xs text-[#7A838D]" data-testid="browse-category-unread">{BROWSE_CATEGORIES_UNREAD}</span>}
          {categories.map(({ id, count }) => (
            <button key={id} type="button" aria-pressed={filters.category === id} onClick={() => onChoose({ category: id })} className={chipClass(filters.category === id)} data-category={id} data-count={count} data-testid="browse-chip">
              {CATEGORY_NAMES[id]} <span className="tabular-nums text-[#7A838D]">{count}</span>
            </button>
          ))}
        </>
      ))}
      {row(LABEL_NAMES.context, 'browse-context', (
        <>
          <button type="button" aria-pressed={filters.context === 'all'} onClick={() => onChoose({ context: 'all' })} className={chipClass(filters.context === 'all')} data-context="all" data-testid="browse-chip">{BROWSE_ANY}</button>
          {contexts.length === 0 && <span className="self-center text-xs text-[#7A838D]">{BROWSE_NO_CONTEXT_YET}</span>}
          {contexts.map(({ context, count }) => (
            <button key={context.slug} type="button" aria-pressed={filters.context === context.slug} onClick={() => onChoose({ context: context.slug })} className={chipClass(filters.context === context.slug)} data-context={context.slug} data-count={count} data-testid="browse-chip">
              <ContextIcon label={context.label} className="w-3.5 h-3.5 text-[#C8963C]" />
              {context.label} <span className="tabular-nums text-[#7A838D]">{count}</span>
            </button>
          ))}
        </>
      ))}
    </div>
  )
}

/** How many of the three rows have a choice (the phone's button says so). */
const chosenCount = (f: BrowseFilters) => [f.kind !== 'all', f.category !== 'all', f.context !== 'all'].filter(Boolean).length

export function BrowseControls({ cards, filters, labelsState, shown, onChoose }: {
  cards: readonly BrowseCard[]
  filters: BrowseFilters
  labelsState: 'loading' | 'unread' | 'ok'
  /** How many cards the list shows now (the sheet's button). */
  shown: number
  onChoose: (patch: Patch) => void
}) {
  const [open, setOpen] = useState(false)
  // The sheet closes with Esc, and never stays open on a wider screen.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <>
      {/* Desktop: three labelled rows. */}
      <div className="hidden sm:block mb-3 rounded-xl p-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }} data-testid="browse-rows">
        <Rows cards={cards} filters={filters} labelsState={labelsState} onChoose={onChoose} />
        {isFiltered({ ...filters, list: null }) && (
          <button type="button" onClick={() => onChoose({ kind: 'all', category: 'all', context: 'all' })} className="mt-3 text-xs text-[#C8963C] hover:underline" data-testid="browse-clear">{BROWSE_CLEAR}</button>
        )}
      </div>
      {/* Phone: one button, one sheet. */}
      <div className="sm:hidden mb-3">
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="browse-sheet" className={`${chipClass(chosenCount(filters) > 0)} min-h-[44px] w-full justify-center`} data-testid="browse-open">
          <SlidersHorizontal aria-hidden className="w-4 h-4" />
          {browseFiltersButton(chosenCount(filters))}
        </button>
      </div>
      {open && (
        <div className="sm:hidden fixed inset-0 z-[70] flex flex-col justify-end" data-testid="browse-sheet-backdrop">
          <button type="button" aria-label={BROWSE_CLEAR} tabIndex={-1} className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div id="browse-sheet" role="dialog" aria-modal="true" aria-label={browseFiltersButton(0)} className="relative max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]" style={{ background: '#0F1113', borderTop: '1px solid rgba(200,150,60,0.25)' }} data-testid="browse-sheet">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-white">{browseFiltersButton(0)}</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#7A838D] hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <Rows cards={cards} filters={filters} labelsState={labelsState} onChoose={onChoose} />
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => onChoose({ kind: 'all', category: 'all', context: 'all' })} className="btn-secondary flex-1 min-h-[44px]" data-testid="browse-clear">{BROWSE_CLEAR}</button>
              <button type="button" onClick={() => setOpen(false)} className="btn-primary flex-1 min-h-[44px]" data-testid="browse-show">{browseShowButton(shown)}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
