'use client'

/**
 * The People block on an agent's own surfaces (Etap 12f): the agent page and the /agents modal. The
 * same component as /check and an item's card (components/trust/PeopleBlock), fed from the agent's
 * attestation entries: both sides per trust context (`statementSides`), the line's counts by the
 * stat row's own derivations (`summarizeAttesters` / `summarizeAgainst`), never a local count.
 *
 * On desktop the question and the Trust / Against pair stand under the people (`SayPair`), on every card;
 * on a phone they are the bar at the bottom (AttestStickyBar) and nothing is drawn here — never both
 * in the DOM (Etap 5a: one way to trust per page).
 */

import type { AttestedEntry } from '@/lib/attestation-reader'
import { useEffect } from 'react'
import { useAccount } from 'wagmi'
import { agentTierOf, statementSides, summarizeAttesters, summarizeAgainst } from '@/lib/agent-profile'
import type { ItemSubject } from '@/lib/attest-service'
import type { CanonicalDomainDef } from '@/lib/canonical-domains'
import { clearSaid, saidLately, showOwnLine } from '@/lib/said-here'
import { ITEM_TRUST_CTA, mapAsk } from '@/lib/people-copy'
import { PeopleBlock, PeopleRecord } from '@/components/trust/PeopleBlock'
import { AttestButton } from '@/components/attest/AttestButton'
import { useMediaQuery, DESKTOP_QUERY } from '@/hooks/useMediaQuery'

/** The desktop pair: rendered only at the desktop width (null before mount: neither). */
export function SayPair({ agentId, agentName, item, preselect, onDone }: { agentId: string; agentName: string; item?: ItemSubject | null; preselect?: CanonicalDomainDef | null; onDone?: () => void }) {
  const desktop = useMediaQuery(DESKTOP_QUERY)
  if (desktop !== true) return null
  return (
    <div className="mt-6" data-testid="people-say">
      <p className="mb-2 text-base font-medium text-white [overflow-wrap:anywhere]" data-testid="say-ask">{mapAsk(agentName)}</p>
      <AttestButton agentId={agentId} agentName={agentName} item={item} preselect={preselect} onDone={onDone} variant="inline" label={ITEM_TRUST_CTA} both className="max-w-md" />
    </div>
  )
}

export function AgentPeople({ entries, loading, agentId, agentName, onSaid, className }: {
  /** null = the read failed: said as such, never "nobody". */
  entries: readonly AttestedEntry[] | null
  loading: boolean
  agentId: string
  agentName: string
  /** The dialog closed after a statement: read the people again. */
  onSaid?: () => void
  className?: string
}) {
  const { address } = useAccount()
  const read = loading ? undefined : entries
  const you = address ?? null
  const mine = !!you && !!read && [...summarizeAttesters(read), ...summarizeAgainst(read)].some((p) => p.wallet.toLowerCase() === you.toLowerCase())
  // Right after a signature the card shows the person's own line (Etap 18).
  useEffect(() => { if (mine && saidLately(agentId) && showOwnLine()) clearSaid() }, [mine, agentId])
  return (
    <PeopleBlock
      framed={false}
      more={false}
      you={you}
      sides={read === undefined ? undefined : read === null ? null : statementSides(read)}
      count={read === undefined ? undefined : read === null ? null : { for: summarizeAttesters(read).length, against: summarizeAgainst(read).length }}
      tier={read ? agentTierOf(read) : null}
      actions={<SayPair agentId={agentId} agentName={agentName} onDone={onSaid} />}
      className={className}
    />
  )
}

/** The agent's full record for the "Every event so far" row: places, days, amounts, the tier and its seats. */
export function AgentPeopleRecord({ entries }: { entries: readonly AttestedEntry[] | null }) {
  if (!entries) return null
  return <PeopleRecord sides={statementSides(entries)} tier={agentTierOf(entries)} attesters={summarizeAttesters(entries)} />
}
