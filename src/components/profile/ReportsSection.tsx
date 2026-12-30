'use client'

/**
 * REPORTS — the negative side of the canonical unit (thesis §4 rule 4):
 * [agent] reported for [safety category] + stake. Same visibility
 * discipline as attestations: who reported, with how much.
 *
 * Empty state is ONE honest line — "No reports on-chain" — phrased as the
 * absence of report claims, never as a safety verdict (thesis §6/§9).
 * Collapsed/secondary by design so it never dominates an unreported profile.
 */

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react'
import { formatTTrust, formatDate } from '@/lib/format'
import type { AgentReport } from '@/lib/agent-profile'
import { PersonName } from '@/components/shared/PersonName'

interface ReportsSectionProps {
  /** null = the read failed — never shown as "No reports on-chain". */
  reports: AgentReport[] | null
  loading: boolean
  /** In a row of the card (Etap 18): the list alone, no frame and no button of its own. */
  bare?: boolean
  className?: string
}


export function ReportsSection({ reports, loading, bare = false, className }: ReportsSectionProps) {
  const [open, setOpen] = useState(false)

  if (loading) {
    return <div className={`h-8 rounded-lg bg-white/[0.03] animate-pulse ${className ?? ''}`} />
  }

  if (bare && reports == null) return <p className="text-sm text-[#B5BDC6]" data-testid="reports-failed">Couldn&apos;t read reports right now — not the same as none.</p>

  if (reports == null) {
    return (
      <div
        className={`rounded-xl border px-4 py-2.5 flex items-center gap-2 ${className ?? ''}`}
        style={{ background: 'rgba(249,115,22,0.03)', borderColor: 'rgba(249,115,22,0.2)' }}
        data-testid="reports-failed"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#4A5260] flex-shrink-0" />
        <span className="text-xs text-[#7A838D]">Couldn&apos;t read reports right now — not the same as none.</span>
      </div>
    )
  }

  if (bare && reports.length === 0) return <p className="text-sm text-[#B5BDC6]" data-testid="reports-empty">No reports on-chain — not a vetting result.</p>

  if (reports.length === 0) {
    return (
      <div
        className={`rounded-xl border px-4 py-2.5 flex items-center gap-2 ${className ?? ''}`}
        style={{ background: 'rgba(249,115,22,0.05)', borderColor: 'rgba(249,115,22,0.3)' }}
        data-testid="reports-empty"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#4A5260] flex-shrink-0" />
        <span className="text-xs text-[#7A838D]">No reports on-chain — not a vetting result.</span>
      </div>
    )
  }

  return (
    <div className={`${bare ? '' : 'rounded-xl border'} ${className ?? ''}`} style={bare ? undefined : { background: 'rgba(249,115,22,0.05)', borderColor: 'rgba(249,115,22,0.3)' }}>
      {!bare && <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-left"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: '#f97316' }}>
          <AlertTriangle className="w-3.5 h-3.5" />
          {reports.length} report{reports.length !== 1 ? 's' : ''} on-chain
        </span>
        <span className="text-[#7A838D]">{open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}</span>
      </button>}
      {(open || bare) && (
        <div className={bare ? 'space-y-1.5' : 'px-4 pb-3 space-y-1.5 border-t border-white/[0.06] pt-2'}>
          {reports.map((r) => (
            <div key={r.tripleId} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold uppercase text-[10px]" style={{ color: '#f97316' }}>{r.category}</span>
                {/* Who filed it; not known (the FeeProxy wrote it and nobody holds it) → no "by" (Etap 12h). */}
                {r.reporter && (
                  <>
                    <span className="text-[#30363d]">·</span>
                    <Link href={`/profile/${r.reporter}`} className="font-mono text-[#C8963C] hover:underline">
                      by <PersonName wallet={r.reporter} label={r.reporterLabel} />
                    </Link>
                  </>
                )}
                <span className="text-[#30363d]">·</span>
                <span className="text-[#7A838D]">{formatDate(r.createdAt)}</span>
              </div>
              <span className="font-mono text-[#B5BDC6] flex-shrink-0">{formatTTrust(r.stakeWei)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
