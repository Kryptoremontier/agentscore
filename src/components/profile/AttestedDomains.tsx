'use client'

/**
 * WHO VOUCHES, AND FOR WHAT — the profile headline (thesis §5): what people
 * vouch this agent is good at, who they are, with how much stake. Rows come
 * from the canonical unit ([agent] is skilled in [canonical domain] +
 * positions), never from legacy skill predicates.
 *
 * Zero attestations → the existing AttestEmptyState (thesis §6: honest
 * "be the first", same AttestButton flow). Shared by the /agents modal and
 * the /agents/[id] route — one component, two surfaces.
 */

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { AttestedEntry } from '@/lib/attestation-reader'
import { summarizeAttesters } from '@/lib/agent-profile'
import { isPastDustFloor } from '@/lib/agent-tier'
import { countsAt, countsFromOf } from '@/lib/trust-age'
import { WHO_VOUCHES_HEADING, WHO_VOUCHES_UNREAD, WHO, peopleLine, people, countsFromLine, notCountedYet } from '@/lib/people-copy'
import { AttestEmptyState } from '@/components/attest/AttestEmptyState'
import { AttestButton } from '@/components/attest/AttestButton'
import { useMediaQuery, DESKTOP_QUERY } from '@/hooks/useMediaQuery'
import { PersonName } from '@/components/shared/PersonName'

interface AttestedDomainsProps {
  /** null = the read failed — shown as unavailable, never as "nobody vouches yet". */
  entries: AttestedEntry[] | null
  loading: boolean
  agentId: string
  agentName: string
  className?: string
}

const fmt = (wei: bigint) => (Number(wei) / 1e18).toFixed(4)

/**
 * The page's ONE primary attest CTA on desktop (Etap 5a) — on a phone it is the
 * AttestStickyBar, and this renders nothing (not merely hidden: one CTA in the DOM).
 * Disconnected too — the click opens the wallet-connect modal and then the vouch
 * flow; it used to be an inert "Connect wallet to attest" label with nowhere to go.
 */
function AttestCta({ agentId, agentName }: { agentId: string; agentName: string }) {
  const desktop = useMediaQuery(DESKTOP_QUERY)
  if (desktop !== true) return null
  return <AttestButton agentId={agentId} agentName={agentName} variant="inline" />
}

export function AttestedDomains({ entries, loading, agentId, agentName, className }: AttestedDomainsProps) {
  if (loading) {
    return (
      <div className={`rounded-2xl p-5 animate-pulse ${className ?? ''}`} style={{ background: 'rgba(46,204,113,0.05)', border: '1px solid rgba(46,204,113,0.15)' }}>
        <div className="h-3 w-40 rounded bg-white/10 mb-3" />
        <div className="h-10 rounded bg-white/5" />
      </div>
    )
  }

  if (entries == null) {
    return (
      <div className={`rounded-2xl px-5 py-4 ${className ?? ''}`} style={{ background: 'rgba(46,204,113,0.03)', border: '1px solid rgba(46,204,113,0.15)' }} data-testid="attested-failed">
        <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: '#2ECC71' }}>{WHO_VOUCHES_HEADING}</p>
        <p className="text-xs text-[#7A838D]">{WHO_VOUCHES_UNREAD}</p>
      </div>
    )
  }

  if (entries.length === 0) {
    return <AttestEmptyState agentId={agentId} agentName={agentName} className={className} />
  }

  // The same distinct-attester count as the modal's stat row: one derivation, never a local Set.
  const attesterCount = summarizeAttesters(entries).length

  return (
    <div className={`rounded-2xl p-5 ${className ?? ''}`} style={{ background: 'rgba(46,204,113,0.06)', border: '1px solid rgba(46,204,113,0.3)' }} data-testid="attested-section">
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: '#2ECC71' }} />
          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: '#2ECC71' }}>
            {WHO_VOUCHES_HEADING}
          </p>
        </div>
        <AttestCta agentId={agentId} agentName={agentName} />
      </div>
      <p className="text-[11px] text-[#7A838D] mb-3" data-testid="who-vouches-line">
        {peopleLine(attesterCount, entries.map((e) => e.domain.label))}
      </p>
      <div className="space-y-2">
        {entries.map((e) => (
          <AttestedRow key={`${e.agentId}:${e.domain.termId}`} entry={e} />
        ))}
      </div>
    </div>
  )
}

function AttestedRow({ entry }: { entry: AttestedEntry }) {
  const [open, setOpen] = useState(false)
  const now = Date.now()
  const waiting = entry.attesterStakes.filter((a) => isPastDustFloor(a.putInWei) && !countsAt(a.since, now)).length
  return (
    <div className="rounded-xl bg-[#0F1113]/80 border border-white/[0.06]">
      {/* Etap 5a: on a phone the row stacks — the domain name on its own line (it wraps, never
          truncates to nothing), the numbers under it; the icon never shrinks into the text. At
          390 px the numbers used to take the whole row: "⛓1attester", no domain name. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3 px-3.5 py-2.5 text-left"
        aria-expanded={open}
        data-testid="attested-row"
      >
        <div className="flex items-start gap-2 min-w-0">
          <span className="text-base leading-5 flex-shrink-0" aria-hidden="true">{entry.domain.emoji}</span>
          <span className="text-sm font-semibold text-white leading-5 break-words min-w-0">{entry.domain.label}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pl-7 sm:pl-0 sm:flex-shrink-0">
          <span className="text-white">{people(entry.distinctAttesters)}</span>
          {waiting > 0 && <span className="text-[#7A838D]" data-testid="row-not-counted">{notCountedYet(waiting)}</span>}
          <span className="text-[#B5BDC6] font-mono">{fmt(entry.totalStake)} tTRUST</span>
          {entry.opposeStake > 0n && (
            <span className="font-mono" style={{ color: '#EF4444' }}>−{fmt(entry.opposeStake)} opposed</span>
          )}
          <span className="text-[#8B5CF6] flex items-center gap-0.5">
            {WHO} {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </span>
        </div>
      </button>
      {open && (
        <div className="px-3.5 pb-3 pt-1 border-t border-white/[0.06] space-y-1">
          {entry.attesterStakes.map((a) => (
            <div key={a.wallet.toLowerCase()} className="flex items-center justify-between text-xs">
              <Link href={`/profile/${a.wallet}`} className="font-mono text-[#C8963C] hover:underline">
                <PersonName wallet={a.wallet} />
              </Link>
              <span className="font-mono text-[#B5BDC6] text-right">
                {fmt(a.putInWei)} tTRUST
                {/* Etap 10a: here from the first minute, counted after 7 days. */}
                {isPastDustFloor(a.putInWei) && !countsAt(a.since, now) && (
                  <span className="block font-sans text-[10px] text-[#7A838D]" data-testid="counts-from">{countsFromLine(countsFromOf(a.since))}</span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
