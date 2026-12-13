'use client'

/**
 * Backers: wallets with positions on the agent's own vault / counter-vault: capital on the
 * agent itself, a different claim from trusting it for a trust context (thesis §4).
 *
 * Etap 12f: the people who trust it are shown in one place only, the People block
 * (components/trust/PeopleBlock.tsx). The green "People who trust it" list that stood here,
 * a second way to show the same people, is gone; this file keeps the backers.
 */

import Link from 'next/link'
import type { Backer } from '@/lib/agent-profile'
import {
  BACKERS_HEADING, BACKERS_NOTE, BACKERS_UNREAD, BACKERS_EMPTY,
} from '@/lib/people-copy'
import { PersonName } from '@/components/shared/PersonName'
import { BACKING_SHADE, BACKING_INK } from '@/lib/backing-colors'

const fmt = (wei: bigint) => (Number(wei) / 1e18).toFixed(4)

/** `backers` null = the read failed — shown as unavailable, never as "no positions". */
export function BackersList({ backers, loading, className }: { backers: Backer[] | null; loading: boolean; className?: string }) {
  return (
    <section className={className}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 mb-2">
        <h4 className="text-sm font-semibold text-white">{BACKERS_HEADING}</h4>
        <span className="text-[10px] text-[#7A838D]">{BACKERS_NOTE}</span>
      </div>
      {loading ? (
        <div className="h-14 rounded-xl bg-white/[0.03] animate-pulse" />
      ) : backers == null ? (
        <p className="text-xs text-[#7A838D] py-3" data-testid="backers-failed">{BACKERS_UNREAD}</p>
      ) : backers.length === 0 ? (
        <p className="text-xs text-[#7A838D] py-3" data-testid="backers-empty">{BACKERS_EMPTY}</p>
      ) : (
        <div className="space-y-1.5">
          {backers.map((b) => (
            <Link
              key={b.wallet.toLowerCase()}
              href={`/profile/${b.wallet}`}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#171A1D] border border-white/[0.06] hover:border-[#C8963C]/30 transition-colors"
            >
              <p className="font-mono text-sm text-white"><PersonName wallet={b.wallet} label={b.label} /></p>
              <div className="flex items-center gap-2 text-xs font-mono flex-shrink-0">
                {b.supportShares > 0n && <span style={{ color: BACKING_SHADE.support }}>↑ {fmt(b.supportShares)}</span>}
                {b.opposeShares > 0n && <span style={{ color: BACKING_INK }}>↓ {fmt(b.opposeShares)}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
