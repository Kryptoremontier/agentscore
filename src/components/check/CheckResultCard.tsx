'use client'

/**
 * The /check answer (Etap 7 Run B): one card — name and origin, the three seals (SealRow lg), "N
 * people vouch · for …", the tier chip with its "?", how old the data is, the backing score under
 * "Details" (Etap 9), and one action: Vouch for this agent. The /agents card's own derivations (lib/check-agent.ts);
 * the server hands it over encoded (bigints) as /agents does with its list.
 *
 * Etap 10b — an item named by its address (`origin: 'item'`): the address is the name, the kind
 * comes from the address, and the fixed not-affiliated line is on every one. Name and address
 * only: no logo, no brand asset. An item's own vault decides nothing, so there is no backing score.
 * With no atom yet the card says "Nobody has said anything about this yet" — not a yes, not a no.
 */

import { useRouter } from 'next/navigation'
import { decodeFromCache } from '@/lib/json-codec'
import { updatedAgoLabel } from '@/lib/agents-page-types'
import type { CheckCard } from '@/lib/check-agent'
import {
  originLabel, WHO_VOUCHES_UNREAD, DETAILS_HEADING, builderAsk,
  ITEM_READ_AS, ITEM_NOT_AFFILIATED, ITEM_NOBODY, ITEM_NOBODY_NOTE, ITEM_USED_IT, ITEM_NOT_LOOKED_UP, ITEM_TRUST_CTA, ITEM_TRUST_MEANS,
} from '@/lib/people-copy'
import { contextBySlug } from '@/lib/trust-contexts'
import { SealRow } from '@/components/agents/SealRow'
import { AgentTierChip } from '@/components/agents/AgentTierChip'
import { BackingScore } from '@/components/agents/BackingScore'
import { Explainer } from '@/components/shared/Explainer'
import { AttestButton } from '@/components/attest/AttestButton'

export function CheckResultCard({ encoded, footer, askSlug = null, lookedUp = true }: {
  encoded: unknown
  footer?: React.ReactNode
  /** Etap 9 — opened from a trust link (`?for=<slug>`): the dialog starts on that trust context. */
  askSlug?: string | null
  /** Etap 10b — false: an address of a kind we never look up (a website, an MCP server URL), with no atom yet. */
  lookedUp?: boolean
}) {
  const router = useRouter()
  const ask = contextBySlug(askSlug)
  const card = decodeFromCache<CheckCard>(encoded)
  const item = card.origin === 'item' ? card.item ?? null : null
  // Nobody has said anything: an item whose people were read and are none (always so before its atom exists).
  const silent = !!item && card.attesters !== null && card.attesters.length === 0
  return (
    <article
      className="rounded-2xl border border-[#C8963C]/25 bg-[#111318]/90 p-5 sm:p-6"
      data-testid="check-result"
      data-agent-id={card.id}
      data-origin={card.origin}
      data-atom={item ? String(item.atom) : undefined}
    >
      <div className="min-w-0">
        {item && <p className="text-xs text-[#7A838D] mb-1">{ITEM_READ_AS}</p>}
        <h2
          className={`${item ? 'text-xl sm:text-2xl font-bold break-all' : 'text-2xl sm:text-3xl font-extrabold break-words'} tracking-display leading-display text-white`}
          data-testid="check-name"
        >
          {card.name}
        </h2>
        <p className="text-xs text-[#7A838D] mt-1" data-testid="check-origin">
          {originLabel(card.origin, item?.kind)}
          {item && (
            <>
              {' · '}
              {/* The thing itself, by its address: a plain link, opened by the person, never fetched by us. */}
              <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-white" data-testid="item-link">
                {new URL(item.url).hostname}
              </a>
            </>
          )}
        </p>
      </div>

      {(!item || item.atom) && (
        <div className="flex items-center gap-1.5 mt-4">
          <AgentTierChip tier={card.tier} loading={false} />
          <Explainer term="tiers" />
        </div>
      )}

      {silent ? (
        <div className="mt-4" data-testid="check-people" data-state="nobody">
          <p className="text-base sm:text-lg text-white">{ITEM_NOBODY}</p>
          <p className="mt-1 text-sm text-[#B5BDC6]">{ITEM_NOBODY_NOTE}</p>
        </div>
      ) : (
        <p
          className={`mt-3 text-base sm:text-lg ${card.line.kind === 'some' ? 'text-[#C8963C] font-medium' : 'text-[#B5BDC6]'}`}
          data-testid="check-people"
        >
          {card.line.claim ?? WHO_VOUCHES_UNREAD}
        </p>
      )}

      {card.attesters && !silent && <SealRow attesters={card.attesters} size="lg" className="mt-4" />}

      {item && !item.atom && !lookedUp && (
        <p className="mt-3 text-sm text-[#B5BDC6]" data-testid="item-not-looked-up">{ITEM_NOT_LOOKED_UP}</p>
      )}

      <p className="mt-4 text-xs text-[#7A838D]" data-testid="check-age" title={card.dataReadAt}>
        {updatedAgoLabel(card.dataAgeSeconds)}
      </p>

      {/* Details (Etap 9): the backing score — one headline number on the card, the people. Closed by default; no JS. */}
      {!item && (
        <details className="mt-3 text-xs text-[#7A838D]" data-testid="check-details">
          <summary className="cursor-pointer select-none py-1.5 w-fit hover:text-white">{DETAILS_HEADING}</summary>
          <span className="mt-1 inline-flex items-center gap-1.5">
            <BackingScore value={card.backing} tip={card.backingTip} />
            <Explainer term="backing" />
          </span>
        </details>
      )}

      <div className="mt-5">
        {item && <p className="mb-2 text-sm font-medium text-white" data-testid="item-used-it">{ITEM_USED_IT}</p>}
        {ask && <p className="mb-2 text-sm text-[#B5BDC6]" data-testid="trust-ask" data-context={ask.slug}>{builderAsk(ask.label)}</p>}
        {item ? (
          <>
            {/* The first statement about an item creates it (lib/attest-service.ts); after it, the page reads the card again. */}
            <AttestButton
              agentId={card.id}
              agentName={card.name}
              variant="hero"
              preselect={ask}
              item={{ address: item.address, atomUri: item.atomUri }}
              label={ITEM_TRUST_CTA}
              onDone={() => router.refresh()}
            />
            <p className="mt-2 text-xs text-[#7A838D]" data-testid="item-trust-means">{ITEM_TRUST_MEANS}</p>
          </>
        ) : (
          <AttestButton agentId={card.id} agentName={card.name} variant="hero" preselect={ask} />
        )}
      </div>

      {item && <p className="mt-4 text-xs text-[#7A838D]" data-testid="not-affiliated">{ITEM_NOT_AFFILIATED}</p>}
      {footer}
    </article>
  )
}
