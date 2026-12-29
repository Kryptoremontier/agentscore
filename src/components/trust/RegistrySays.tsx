'use client'

/**
 * "What its registry says" (Etap 17, run B): the registry's own facts about one address, above the
 * people and never among them. Amber and neutral only: green and red stay Trust and Against.
 *
 * Every sentence is lib/registry-facts.ts's. A failed read says it could not be read; it is never
 * drawn as "no warnings". No warning is not safety, and the block says so each time it has none.
 */

import { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { factLines, REGISTRY_SAYS, sourcesLine, type FactWarning, type RegistryFacts } from '@/lib/registry-facts'
import type { GateRelated } from '@/lib/gate-facts'
import { searchPeopleLine } from '@/lib/people-copy'

export interface RegistryBlock { facts: RegistryFacts; warnings: ReadonlyArray<FactWarning | string>; related: GateRelated | null }

type Read = { status: 'reading' } | { status: 'failed' } | { status: 'read'; block: RegistryBlock }

export const AMBER = '#E0A94A'

/** The small amber mark of a thing with a warning. */
export function WarningMark({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${className}`} style={{ color: AMBER }} data-testid="registry-mark" title={REGISTRY_SAYS.mark}>
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">{REGISTRY_SAYS.mark}</span>
    </span>
  )
}

export function RegistrySays({ address, block, about, className = '' }: {
  /** Which address the block is about, when it is not the page's own (a package of a listed tool). */
  about?: string
  /** Read here, from the app's own route, when no block is handed in. */
  address?: string | null
  /** A block already read (the gate's answer carries one). */
  block?: RegistryBlock | null
  className?: string
}) {
  const [read, setRead] = useState<Read>(block ? { status: 'read', block } : { status: 'reading' })
  // A panel can hold several of these (one per package page): each heading has its own id.
  const headingId = useId()

  useEffect(() => {
    if (block) { setRead({ status: 'read', block }); return }
    if (!address) return
    let cancelled = false
    setRead({ status: 'reading' })
    fetch('/api/items/facts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }) })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { success?: boolean; data?: RegistryBlock } | null
        if (cancelled) return
        setRead(res.ok && json?.success && json.data ? { status: 'read', block: json.data } : { status: 'failed' })
      })
      .catch(() => { if (!cancelled) setRead({ status: 'failed' }) })
    return () => { cancelled = true }
  }, [address, block])

  if (!block && !address) return null
  const facts = read.status === 'read' ? read.block.facts : null
  const warnings = read.status === 'read' ? read.block.warnings.map((w) => (typeof w === 'string' ? w : w.text)) : []
  const related = read.status === 'read' ? read.block.related : null
  const state = read.status !== 'read' ? read.status : facts!.status === 'none' || facts!.status === 'unread' ? facts!.status : warnings.length > 0 ? 'warnings' : 'no-warnings'
  const sources = facts ? sourcesLine(facts) : null

  return (
    <section className={`rounded-xl border border-white/10 bg-white/[0.03] p-4 ${className}`} data-testid="registry-says" data-state={state} aria-labelledby={headingId}>
      <h3 id={headingId} className="text-sm font-semibold text-white">{REGISTRY_SAYS.heading}</h3>
      {about && <p className="mt-0.5 text-xs text-[#7A838D] break-all" data-testid="registry-about">{REGISTRY_SAYS.about(about)}</p>}
      {read.status === 'reading' && <p className="mt-2 text-sm text-[#7A838D]">{REGISTRY_SAYS.reading}</p>}
      {(read.status === 'failed' || facts?.status === 'unread') && <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="registry-unread">{REGISTRY_SAYS.unread}</p>}
      {facts?.status === 'none' && <p className="mt-2 text-sm text-[#7A838D]" data-testid="registry-none">{REGISTRY_SAYS.none}</p>}
      {warnings.length > 0 && (
        <ul className="mt-2 space-y-2" data-testid="registry-warnings">
          {warnings.map((w) => (
            <li key={w} className="flex items-start gap-2 text-sm" style={{ color: AMBER }} data-testid="registry-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{w}</span>
            </li>
          ))}
        </ul>
      )}
      {facts && (facts.status === 'read' || facts.status === 'partial') && (
        <>
          {warnings.length === 0 && <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="registry-no-warning">{REGISTRY_SAYS.noWarning}</p>}
          <ul className="mt-2 space-y-1 text-xs text-[#7A838D]" data-testid="registry-facts">
            {factLines(facts).map((line) => <li key={line} className="break-words">{line}</li>)}
          </ul>
          {related && (
            <p className="mt-2 text-xs text-[#B5BDC6]" data-testid="registry-related">
              {REGISTRY_SAYS.related[related.relation]}:{' '}
              <Link href={`/check?q=${encodeURIComponent(related.address).replace(/%2F/gi, '/')}`} className="text-[#C8963C] hover:underline break-all">{related.address}</Link>
              {' · '}
              {related.people === null ? REGISTRY_SAYS.relatedUnread : searchPeopleLine(related.people.for, related.people.against)}
              {'. '}{REGISTRY_SAYS.relatedApart}
            </p>
          )}
          {sources && <p className="mt-2 text-xs text-[#5C6570]" data-testid="registry-sources">{sources}</p>}
        </>
      )}
    </section>
  )
}
