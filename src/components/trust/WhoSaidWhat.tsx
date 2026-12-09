'use client'

/**
 * Who said what (Etap 11, plan §3 screen 1): the people list with both sides. Two parts, Trust
 * ("it worked for me") and Against ("it didn't work for me"), each per trust context, each person
 * by name with the side, their place and the day their position started; a person who does not
 * count yet says from when. Wallets on both sides of a statement are named last with the rule:
 * not counted on either.
 *
 * The people against are never folded into a number only: when somebody is against, the list is
 * there. Names and dates only: no amount (above the dust floor the amount decides nothing).
 */

import Link from 'next/link'
import type { StatementSides, SideContext } from '@/lib/agent-profile'
import {
  WHO_SAID_WHAT, SIDE_HEADING, SIDE_LABEL, people, sinceLine, countsFromLine, BELOW_FLOOR,
  BOTH_SIDES_HEADING, BOTH_SIDES_RULE, bothSidesFor,
} from '@/lib/people-copy'
import { PersonName } from '@/components/shared/PersonName'

const SIDE_COLOR = { trust: '#2ECC71', against: '#EF6B6B' } as const

function SideBlock({ side, contexts }: { side: 'trust' | 'against'; contexts: readonly SideContext[] }) {
  if (contexts.length === 0) return null
  return (
    <section data-testid={`side-${side}`} data-side={side} aria-label={SIDE_HEADING[side]}>
      <h3 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: SIDE_COLOR[side] }}>{SIDE_HEADING[side]}</h3>
      <div className="mt-2 space-y-3">
        {contexts.map((c) => (
          <div key={c.termId} data-testid="side-context" data-context={c.label}>
            <p className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words font-medium text-white">{c.label}</span>
              <span className="flex-shrink-0 text-xs text-[#B5BDC6]">{people(c.people.length)}</span>
            </p>
            <ul className="mt-1 space-y-1">
              {c.people.map((p) => (
                <li
                  key={p.wallet.toLowerCase()}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs"
                  data-testid="side-person"
                  data-side={side}
                  data-counts={String(p.counts)}
                >
                  <span className="flex min-w-0 items-baseline gap-2">
                    <Link href={`/profile/${p.wallet}`} className="min-w-0 truncate font-mono text-[#C8963C] hover:underline">
                      <PersonName wallet={p.wallet} />
                    </Link>
                    <span className="flex-shrink-0 font-medium" style={{ color: SIDE_COLOR[side] }} data-testid="side-label">{SIDE_LABEL[side]}</span>
                  </span>
                  <span className="text-right text-[#B5BDC6]">
                    <span data-testid="side-since">{sinceLine(p.place, p.since)}</span>
                    {p.countsFrom !== undefined && (
                      <span className="block text-[10px] text-[#7A838D]" data-testid="counts-from">{countsFromLine(p.countsFrom)}</span>
                    )}
                    {p.belowFloor && <span className="block text-[10px] text-[#7A838D]" data-testid="below-floor">{BELOW_FLOOR}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export function WhoSaidWhat({ sides, className = '' }: {
  /** lib/agent-profile.ts statementSides(entries). */
  sides: StatementSides
  className?: string
}) {
  if (sides.trust.length === 0 && sides.against.length === 0 && sides.bothSides.length === 0) return null
  return (
    <div
      className={`rounded-xl border border-white/[0.06] bg-[#0F1113]/80 px-3.5 py-3 space-y-4 ${className}`}
      data-testid="who-said-what"
      role="group"
      aria-label={WHO_SAID_WHAT}
    >
      <SideBlock side="trust" contexts={sides.trust} />
      <SideBlock side="against" contexts={sides.against} />
      {sides.bothSides.length > 0 && (
        <section data-testid="both-sides" aria-label={BOTH_SIDES_HEADING}>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#B5BDC6]">{BOTH_SIDES_HEADING}</h3>
          <ul className="mt-2 space-y-1">
            {sides.bothSides.map((b) => (
              <li key={b.wallet.toLowerCase()} className="text-xs text-[#B5BDC6]" data-testid="both-sides-person">
                <Link href={`/profile/${b.wallet}`} className="font-mono text-[#C8963C] hover:underline"><PersonName wallet={b.wallet} /></Link>
                {': '}{bothSidesFor(b.domains)}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[11px] text-[#7A838D]" data-testid="both-sides-rule">{BOTH_SIDES_RULE}</p>
        </section>
      )}
    </div>
  )
}
