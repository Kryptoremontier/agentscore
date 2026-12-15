'use client'

/**
 * "What we read about it" (Etap 14c), on the /check card: the three things we read, never typed by
 * anyone — what it is, what it says it does (with where that was read and its "?"), and whether it is
 * already on Intuition. One way to say a label is wrong: the existing report form, opened with the
 * card named. A person cannot set a category here or anywhere.
 */

import type { CheckRead as CheckReadData } from '@/lib/check-read'
import { CategoryLabel } from '@/components/items/CategoryLabel'
import { ReportBugLink } from '@/components/layout/ReportBugLink'
import {
  CHECK_READ_HEADING, CHECK_READ_NOTE, CHECK_READ_ATOM_LABEL, CHECK_READ_ATOM_YES, CHECK_READ_ATOM_NO, CHECK_READ_WRONG,
  LABEL_NAMES, SHOWN_KIND_LABEL, categoryFrom, checkReadReport,
} from '@/lib/people-copy'

export function CheckRead({ read, name }: { read: CheckReadData; name: string }) {
  const c = read.category
  return (
    <section className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-sm" data-testid="check-read" aria-label={CHECK_READ_HEADING}>
      <h3 className="eyebrow text-[#7A838D]">{CHECK_READ_HEADING}</h3>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
        <dt className="text-[#7A838D]">{LABEL_NAMES.kind}</dt>
        <dd className="text-[#B5BDC6]" data-testid="check-read-kind" data-kind={read.kind}>{SHOWN_KIND_LABEL[read.kind]}</dd>
        <dt className="text-[#7A838D]">{LABEL_NAMES.category}</dt>
        <dd className="min-w-0" data-testid="check-read-category">
          <CategoryLabel view={c} explain />
          {c.status === 'declared' && <span className="block text-xs text-[#7A838D]" data-testid="check-read-source">{categoryFrom(c.source)}</span>}
        </dd>
        <dt className="text-[#7A838D]">{CHECK_READ_ATOM_LABEL}</dt>
        <dd className="text-[#B5BDC6]" data-testid="check-read-atom" data-atom={String(read.atom)}>{read.atom ? CHECK_READ_ATOM_YES : CHECK_READ_ATOM_NO}</dd>
      </dl>
      <p className="mt-2 text-xs text-[#7A838D]">{CHECK_READ_NOTE}</p>
      <ReportBugLink
        label={CHECK_READ_WRONG}
        initialMessage={checkReadReport(name)}
        testId="check-read-wrong"
        className="mt-1 text-xs text-[#C8963C] underline underline-offset-2 hover:text-[#E8B84B]"
      />
    </section>
  )
}
