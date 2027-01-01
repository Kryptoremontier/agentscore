'use client'

/**
 * "What its registry says" (Etap 17, run B): the registry's own facts about one address, above the
 * people and never among them. Amber and neutral only: green and red stay Trust and Against.
 *
 * Every sentence is lib/registry-facts.ts's. A failed read says it could not be read; it is never
 * drawn as "no warnings". A fact comes first: the warnings, or which sources had none; then, small, that no
 * warning is not safety.
 */

import { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { factLines, noWarningsLine, otherVersionLine, partLine, REGISTRY_SAYS, sourcesLine, type FactsSource, type FactWarning, type RegistryFacts } from '@/lib/registry-facts'
import type { GateRelated } from '@/lib/gate-facts'
import { REPOSITORY_WARNS, moreWarnings, searchPeopleLine, whoSaysNew, whoWarns } from '@/lib/people-copy'

export interface RegistryBlock { facts: RegistryFacts; warnings: ReadonlyArray<FactWarning | string>; related: GateRelated | null; /** On how many tools it runs, when that is known (lib/map-runs-on.ts); only the app's own route says it. */ runsOn?: number | null }

export type RegistryRead = { status: 'reading' } | { status: 'failed' } | { status: 'read'; block: RegistryBlock }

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

const readRegistry = (address: string): Promise<RegistryRead> =>
  fetch('/api/items/facts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }) })
    .then(async (res): Promise<RegistryRead> => {
      const json = (await res.json().catch(() => null)) as { success?: boolean; data?: RegistryBlock } | null
      return res.ok && json?.success && json.data ? { status: 'read', block: json.data } : { status: 'failed' }
    })
    .catch((): RegistryRead => ({ status: 'failed' }))

/** One address's block, from the app's own route. null = nothing to ask (no address, or `off`). */
export function useRegistry(address: string | null | undefined, off = false): RegistryRead | null {
  const [read, setRead] = useState<RegistryRead>({ status: 'reading' })
  useEffect(() => {
    if (!address || off) return
    let cancelled = false
    setRead({ status: 'reading' })
    readRegistry(address).then((r) => { if (!cancelled) setRead(r) })
    return () => { cancelled = true }
  }, [address, off])
  return address && !off ? read : null
}

/** The same for several addresses at once (a listed tool named by its packages): one read each, in the order given. */
export function useRegistries(addresses: readonly string[]): RegistryRead[] {
  const key = addresses.join(' ')
  const [reads, setReads] = useState<ReadonlyMap<string, RegistryRead>>(new Map())
  useEffect(() => {
    let cancelled = false
    setReads(new Map())
    for (const address of key ? key.split(' ') : []) {
      readRegistry(address).then((read) => { if (!cancelled) setReads((had) => new Map(had).set(address, read)) })
    }
    return () => { cancelled = true }
  }, [key])
  return addresses.map((a) => reads.get(a) ?? { status: 'reading' })
}

/** The same reads with the version somebody names for each page: an exact spelling first, letter case folded. */
export function withVersionNamed(reads: RegistryRead[], pages: readonly string[], versions: Record<string, string> | null | undefined): RegistryRead[] {
  if (!versions) return reads
  const by = new Map(Object.entries(versions).map(([page, v]) => [page.toLowerCase(), v]))
  return reads.map((read, i) => {
    const versionNamed = by.get(pages[i].toLowerCase())
    return read.status === 'read' && versionNamed ? { status: 'read', block: { ...read.block, facts: { ...read.block.facts, versionNamed } } } : read
  })
}

export const hasWarnings = (read: RegistryRead | null): boolean => read?.status === 'read' && read.block.warnings.length > 0

function WarningLine({ text }: { text: string }) {
  return (
    <li className="flex items-start gap-2 text-sm" style={{ color: AMBER }} data-testid="registry-warning">
      <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden />
      <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
    </li>
  )
}

/**
 * The top of the card when a registry warns (Etap 18): who warns, then its own words, then how many more
 * there are, one tap away. The facts it was read with stand in the card's "What its registry says" row.
 */
export function RegistryWarns({ read, about, className = '' }: { read: RegistryRead; /** Which package it is about, when that is not the name over it. */ about?: string; className?: string }) {
  if (read.status !== 'read' || read.block.warnings.length === 0) return null
  const [first, ...rest] = read.block.warnings
  const text = (w: FactWarning | string) => (typeof w === 'string' ? w : w.text)
  return (
    <section className={className} data-testid="registry-warns" aria-live="polite">
      <h2 className="text-[22px] leading-7 font-bold" style={{ color: AMBER }} data-testid="registry-warns-who">{warnsHeading(first, read.block.facts.sources[0])}</h2>
      <p className="mt-1 text-base text-white [overflow-wrap:anywhere]" data-testid="registry-warning">{text(first)}</p>
      {about && <p className="mt-1 text-sm text-[#B5BDC6] break-all" data-testid="registry-about">{REGISTRY_SAYS.about(about)}</p>}
      {rest.length > 0 && (
        <details className="group/more" data-testid="registry-more-warnings">
          <summary className="flex min-h-[44px] w-fit cursor-pointer select-none list-none items-center text-sm text-[#B5BDC6] underline underline-offset-4 hover:text-white [&::-webkit-details-marker]:hidden">{moreWarnings(rest.length)}</summary>
          <ul className="space-y-2" data-testid="registry-warnings">{rest.map((w) => <WarningLine key={text(w)} text={text(w)} />)}</ul>
        </details>
      )}
    </section>
  )
}

/**
 * Over a map's tools, the thing in the middle itself (Etap 20 A): its card's own first warning with the mark a tool's
 * row has, the others one tap away. A source that did not answer is said; nothing flagged and everything read is no line.
 */
export function MiddleWarns({ said, name, className = '' }: { said: { address: string; facts: RegistryFacts; warnings: readonly FactWarning[] }; /** Which of two sides it is. */ name?: string; className?: string }) {
  const [first, ...rest] = said.warnings
  const missing = said.facts.status === 'unread' ? (said.facts.unread.length ? partLine(said.facts) ?? REGISTRY_SAYS.unread : REGISTRY_SAYS.unread) : partLine(said.facts)
  if (!first && !missing) return null
  return (
    <section className={`max-w-4xl ${className}`} aria-label={REGISTRY_SAYS.heading} data-testid="map-middle-says" data-address={said.address} data-state={first ? 'warnings' : 'unread'}>
      {name && <p className="text-sm font-semibold text-white break-words">{name}</p>}
      {first && <ul data-testid="map-middle-warning"><WarningLine text={first.text} /></ul>}
      {missing && <p className={`text-sm text-[#B5BDC6] ${first ? 'mt-1' : ''}`} data-testid="map-middle-unread">{missing}</p>}
      {rest.length > 0 && (
        <details className="group/more">
          <summary className="flex min-h-[44px] w-fit cursor-pointer select-none list-none items-center text-sm text-[#B5BDC6] underline underline-offset-4 hover:text-white [&::-webkit-details-marker]:hidden">{moreWarnings(rest.length)}</summary>
          <ul className="space-y-2">{rest.map((w) => <WarningLine key={w.text} text={w.text} />)}</ul>
        </details>
      )}
    </section>
  )
}

/** Who says it, never what we make of it. `source`: the registry of the address, for the words that are its own. */
export function warnsHeading(w: FactWarning | string, source: FactsSource | undefined): string {
  const registry = source ?? 'Its registry'
  if (typeof w === 'string') return whoWarns(registry)
  switch (w.kind) {
    case 'advisory': return whoWarns('OSV')
    case 'archived': return whoWarns('GitHub')
    case 'repository': return REPOSITORY_WARNS
    case 'new': return whoSaysNew(registry)
    default: return whoWarns(registry)
  }
}

export function RegistrySays({ address, block, read: given, about, who, folded = false, bare = false, className = '' }: {
  /** In a row of the card (Etap 18): no frame and no heading of its own, and the warnings stand at the top of the card, not here. */
  bare?: boolean
  /** Which address the block is about, when it is not the page's own (a package of a listed tool). */
  about?: string
  /** Who names another version than the latest ("server-github asks for 1.0.1."); left out = the person who asks. */
  who?: string
  /** Read here, from the app's own route, when no block is handed in. */
  address?: string | null
  /** A block already read (the gate's answer carries one). */
  block?: RegistryBlock | null
  /** A read the page made itself (`useRegistry`), because the block's place depends on it. */
  read?: RegistryRead | null
  /** The dates, the repository and the sources stand under "Details", closed (the map's panel). */
  folded?: boolean
  className?: string
}) {
  const own = useRegistry(address, !!block || !!given)
  const read: RegistryRead = given ?? (block ? { status: 'read', block } : own ?? { status: 'reading' })
  // A panel can hold several of these (one per package page): each heading has its own id.
  const headingId = useId()

  if (!block && !address && !given) return null
  const facts = read.status === 'read' ? read.block.facts : null
  const warnings = read.status === 'read' ? read.block.warnings.map((w) => (typeof w === 'string' ? w : w.text)) : []
  const related = read.status === 'read' ? read.block.related : null
  const state = read.status !== 'read' ? read.status : facts!.status === 'none' || facts!.status === 'unread' ? facts!.status : warnings.length > 0 ? 'warnings' : 'no-warnings'
  const sources = facts ? sourcesLine(facts) : null
  const nothing = facts ? noWarningsLine(facts) : null
  const missing = facts ? partLine(facts) : null
  const version = facts ? otherVersionLine(facts, who) : null
  // What was read, with nothing judged: the dates, the repository, the two addresses that name each other.
  const rest = facts && (
    <>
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
      {/* With warnings the sources are named here; without any, the first line has named them. */}
      {sources && (warnings.length > 0 || !nothing) && <p className="mt-2 text-xs text-[#7A838D]" data-testid="registry-sources">{sources}</p>}
    </>
  )

  return (
    <section className={`${bare ? '' : 'rounded-xl border border-white/10 bg-white/[0.03] p-4'} ${className}`} data-testid="registry-says" data-state={state} aria-labelledby={headingId}>
      <h3 id={headingId} className={bare ? 'sr-only' : 'text-sm font-semibold text-white'}>{REGISTRY_SAYS.heading}</h3>
      {about && <p className="mt-0.5 text-xs text-[#7A838D] break-all" data-testid="registry-about">{REGISTRY_SAYS.about(about)}</p>}
      {read.status === 'reading' && <p className="mt-2 text-sm text-[#7A838D]">{REGISTRY_SAYS.reading}</p>}
      {(read.status === 'failed' || facts?.status === 'unread') && <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="registry-unread">{REGISTRY_SAYS.unread}</p>}
      {facts?.status === 'none' && <p className="mt-2 text-sm text-[#7A838D]" data-testid="registry-none">{REGISTRY_SAYS.none}</p>}
      {!bare && warnings.length > 0 && (
        <ul className="mt-2 space-y-2" data-testid="registry-warnings">
          {warnings.map((w) => <WarningLine key={w} text={w} />)}
        </ul>
      )}
      {facts && (facts.status === 'read' || facts.status === 'partial') && (
        <>
          {warnings.length === 0 && nothing && <p className="mt-2 text-sm text-white" data-testid="registry-no-warnings-from">{nothing}</p>}
          {version && <p className="mt-1.5 text-sm text-[#B5BDC6]" data-testid="registry-version">{version}</p>}
          {missing && <p className="mt-1.5 text-sm text-[#B5BDC6]" data-testid="registry-part-unread">{missing}</p>}
          {warnings.length === 0 && <p className="mt-1 text-xs text-[#7A838D]" data-testid="registry-no-warning">{REGISTRY_SAYS.noWarning}</p>}
          {folded ? (
            <details className="mt-1 text-xs text-[#7A838D]" data-testid="registry-details">
              <summary className="w-fit cursor-pointer select-none py-1.5 hover:text-white">{REGISTRY_SAYS.details}</summary>
              {rest}
            </details>
          ) : rest}
        </>
      )}
    </section>
  )
}
