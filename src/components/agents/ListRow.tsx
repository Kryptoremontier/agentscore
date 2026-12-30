/**
 * One row of the list (Etap 18), for an agent, a tool and a skill alike: its name, what it is, and what
 * people say of it and for what. No backing number, no shares, no wallets, no tier: those stand on its card.
 */

import { ChevronRight } from 'lucide-react'
import { Breakable } from '@/components/shared/Breakable'
import { ITEM_USED_IT, ROW_BUILDER_SAYS, ROW_NOBODY, SHOWN_KIND_LABEL, rowFor, rowSays } from '@/lib/people-copy'
import type { ShownKind } from '@/lib/shown-kind'

export interface RowPeople { for: number; against: number; contexts: readonly string[]; disputed: boolean; /** AgentScore itself, and only the person who builds it has spoken. */ onlyItsBuilder?: boolean }

/** `people`: undefined = on its way, null = the read failed, and then nothing is claimed. */
export function ListRow({ name, kind, where, category, people, invite = false }: {
  name: string
  kind: ShownKind
  /** Where it comes from, when that says more than its name ("GitHub repository", "ERC-8004"). */
  where?: string | null
  category?: React.ReactNode
  people: RowPeople | null | undefined
  /** Nobody has spoken: "Used it?" (a tool of ours) instead of a sentence. */
  invite?: boolean
}) {
  const spoken = !!people && people.for + people.against > 0
  const state = people === undefined ? 'loading' : people === null ? 'unread' : spoken ? 'some' : 'none'
  return (
    <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-base font-semibold text-white [overflow-wrap:anywhere]" data-testid="row-name"><Breakable text={name} /></span>
        <span className="block text-sm text-[#B5BDC6]">
          <span data-testid="kind-label" data-kind={kind}>{SHOWN_KIND_LABEL[kind]}</span>
          {where && <span>{'\u00a0· '}{where}</span>}
          {category}
        </span>
        <span className="block min-h-[20px] text-sm" data-testid="row-people" data-state={state} data-against={spoken ? people.against : undefined} aria-busy={state === 'loading' || undefined}>
          {state === 'loading' && <span aria-hidden className="inline-block h-2.5 w-24 animate-pulse rounded bg-white/[0.08] align-middle" />}
          {spoken && <><span className="text-[#E8B84B]">{people.onlyItsBuilder ? ROW_BUILDER_SAYS : rowSays(people.for, people.against, people.disputed)}</span>{people.contexts.length > 0 && <span className="text-[#B5BDC6]">{people.against > 0 ? ' · ' : ' '}{rowFor(people.contexts)}</span>}</>}
          {state === 'none' && (invite ? <span className="text-[#E8B84B]" data-testid="item-tile-invite">{ITEM_USED_IT}</span> : <span className="text-[#B5BDC6]">{ROW_NOBODY}</span>)}
        </span>
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 flex-shrink-0 text-[#7A838D]" />
    </span>
  )
}

/** The rows' frame: one column, or two on a wide screen ("Grid"); a hairline over each, no box in a box. */
export const LIST_ROWS = (columns: boolean) => `grid gap-x-10 ${columns ? 'lg:grid-cols-2' : ''}`
export const LIST_ROW = 'flex h-full w-full cursor-pointer items-center border-t border-white/[0.08] py-3 text-left hover:bg-white/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70'
