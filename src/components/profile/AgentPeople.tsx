'use client'

/**
 * The People block on an agent's own surfaces (Etap 12f): the agent page and the /agents modal. The
 * same component as /check and an item's card (components/trust/PeopleBlock), fed from the agent's
 * attestation entries: both sides per trust context (`statementSides`), the line's counts by the
 * stat row's own derivations (`summarizeAttesters` / `summarizeAgainst`), never a local count.
 *
 * On desktop the block's header carries the page's Trust / Against pair, the same pair as /check; on
 * a phone that pair is the bar at the bottom (AttestStickyBar) and nothing is drawn here — never both
 * in the DOM (Etap 5a: one way to trust per page).
 */

import type { AttestedEntry } from '@/lib/attestation-reader'
import { statementSides, summarizeAttesters, summarizeAgainst } from '@/lib/agent-profile'
import { ITEM_TRUST_CTA } from '@/lib/people-copy'
import { PeopleBlock } from '@/components/trust/PeopleBlock'
import { AttestButton } from '@/components/attest/AttestButton'
import { useMediaQuery, DESKTOP_QUERY } from '@/hooks/useMediaQuery'

/** The desktop pair: rendered only at the desktop width (null before mount: neither). */
function SayPair({ agentId, agentName }: { agentId: string; agentName: string }) {
  const desktop = useMediaQuery(DESKTOP_QUERY)
  if (desktop !== true) return null
  return (
    <div className="w-[340px] max-w-full" data-testid="people-say">
      <AttestButton agentId={agentId} agentName={agentName} variant="inline" label={ITEM_TRUST_CTA} both />
    </div>
  )
}

export function AgentPeople({ entries, loading, agentId, agentName, className }: {
  /** null = the read failed: said as such, never "nobody". */
  entries: readonly AttestedEntry[] | null
  loading: boolean
  agentId: string
  agentName: string
  className?: string
}) {
  const read = loading ? undefined : entries
  return (
    <PeopleBlock
      sides={read === undefined ? undefined : read === null ? null : statementSides(read)}
      count={read === undefined ? undefined : read === null ? null : { for: summarizeAttesters(read).length, against: summarizeAgainst(read).length }}
      actions={<SayPair agentId={agentId} agentName={agentName} />}
      className={className}
    />
  )
}
