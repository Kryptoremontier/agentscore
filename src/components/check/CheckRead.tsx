'use client'

/**
 * "What we read about it" (Etap 14c), in a row of the card (Etap 18): the three things we read, never typed by
 * anyone — what it is, what it says it does (with where that was read and its "?"), and whether it is
 * already on Intuition. One way to say a label is wrong: the card's last row, the existing report form with
 * the card named. A person cannot set a category here or anywhere.
 */

import type { CheckRead as CheckReadData } from '@/lib/check-read'
import { CategoryLabel } from '@/components/items/CategoryLabel'
import {
  CHECK_READ_HEADING, CHECK_READ_NOTE, CHECK_READ_ATOM_LABEL, CHECK_READ_ATOM_YES, CHECK_READ_ATOM_NO,
  LABEL_NAMES, SHOWN_KIND_LABEL, categoryFrom,
} from '@/lib/people-copy'

export function CheckRead({ read }: { read: CheckReadData }) {
  const c = read.category
  return (
    <section className="text-sm" data-testid="check-read" aria-label={CHECK_READ_HEADING}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="text-[#7A838D]">{LABEL_NAMES.kind}</dt>
        <dd className="text-[#B5BDC6]" data-testid="check-read-kind" data-kind={read.kind}>{SHOWN_KIND_LABEL[read.kind]}</dd>
        <dt className="text-[#7A838D]">{LABEL_NAMES.category}</dt>
        <dd className="min-w-0" data-testid="check-read-category">
          <CategoryLabel view={c} explain />
          {c.status === 'declared' && <span className="block text-[#7A838D]" data-testid="check-read-source">{categoryFrom(c.source)}</span>}
        </dd>
        <dt className="text-[#7A838D]">{CHECK_READ_ATOM_LABEL}</dt>
        <dd className="text-[#B5BDC6]" data-testid="check-read-atom" data-atom={String(read.atom)}>{read.atom ? CHECK_READ_ATOM_YES : CHECK_READ_ATOM_NO}</dd>
      </dl>
      <p className="mt-2 text-[#7A838D]">{CHECK_READ_NOTE}</p>
    </section>
  )
}
