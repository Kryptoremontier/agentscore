'use client'

/**
 * The agent header's stat row and its demoted backing line — one component for the /agents modal
 * and the /agents/[id] profile (Etap 5a), rendering lib/agent-profile.ts statRowView. Primary:
 * the people who vouch (people vouching, areas, tTRUST behind vouches, reports — thesis §4).
 * Secondary, muted, never a box: backing on the atom vault, which never changes the tier (thesis §6).
 * The backing score is under Details (Etap 9, components/profile/AgentDetails): not a second number here.
 * 2×2 on a phone, 1×4 from md. "—" = not read, never 0.
 * Etap 6: a "?" explains "vouch" and "tTRUST" at their first use (beside the People and
 * tTRUST numbers); Etap 18: numbers in columns, no box in the card's box (components/shared/Explainer).
 */

import type { ReactNode } from 'react'
import { TooltipWrapper } from '@/components/ui/tooltip'
import type { StatRowView } from '@/lib/agent-profile'
import { STAT_ROW_TOOLTIP, STAT_PEOPLE, STAT_STAKE, type ExplainerTerm } from '@/lib/people-copy'
import { Explainer } from '@/components/shared/Explainer'

/** The boxes whose label is the word's first use on the modal and the profile. */
const BOX_EXPLAINER: Record<string, ExplainerTerm> = {
  [STAT_PEOPLE(1)]: 'vouch',
  [STAT_PEOPLE(2)]: 'vouch',
  [STAT_STAKE]: 'ttrust',
}

export function ProfileStatRow({ view, footer }: {
  view: StatRowView
  footer?: ReactNode
}) {
  return (
    <div data-testid="stat-row">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-4">
        {view.boxes.map((s) => (
          <div key={s.label} className="min-w-0" data-testid="stat-box">
            {/* Etap 12f: an amount is never drawn as large as a count of people — the tTRUST box's number is smaller and muted. */}
            <p className={`flex items-center gap-2 ${s.label === STAT_STAKE ? 'text-sm leading-7 font-semibold text-[#B5BDC6]' : 'text-lg font-bold text-white'}`}>
              <span data-testid="stat-value">{s.value}</span>
              {BOX_EXPLAINER[s.label] && <Explainer term={BOX_EXPLAINER[s.label]} />}
            </p>
            <p className="text-xs text-[#B5BDC6] mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-2.5">
        <TooltipWrapper content={STAT_ROW_TOOLTIP}>
          <p className="text-xs text-[#7A838D] cursor-help" data-testid="backers-line">{view.backersLine}</p>
        </TooltipWrapper>
        {footer}
      </div>
    </div>
  )
}
