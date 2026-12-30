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
 *
 * Etap 13 — an item with an atom also carries "Reports from agents: …" with "Source: ARP" (Etap 14g): what agents' software reported
 * through ARP, on its own line with a link to ARP. A separate signal: it is not in the people line,
 * the seals or the chip.
 */

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { decodeFromCache } from '@/lib/json-codec'
import { updatedAgoLabel } from '@/lib/agents-page-types'
import type { CheckCard } from '@/lib/check-agent'
import {
  originLabel, DETAILS_HEADING, builderAsk,
  ADD_NOT_LISTED_YET, ITEM_READ_AS, ITEM_NOT_AFFILIATED, ITEM_NOBODY_NOTE, ITEM_USED_IT, ITEM_NOT_LOOKED_UP, ITEM_TRUST_CTA,
  CHECK_MAP_LINK, ARP_REPORT_SOURCE, ARP_REPORT_NOTE, arpReportSentence,
} from '@/lib/people-copy'
import { ARP_URL, type ArpUsage } from '@/lib/arp-usage'
import { SEED_BY_ATOM_ID } from '@/lib/seed-items'
import { contextBySlug } from '@/lib/trust-contexts'
import { SealRow } from '@/components/agents/SealRow'
import { RegistrySays, hasWarnings, useRegistry } from '@/components/trust/RegistrySays'
import { PeopleBlock } from '@/components/trust/PeopleBlock'
import { AgentTierChip } from '@/components/agents/AgentTierChip'
import { BackingScore } from '@/components/agents/BackingScore'
import { Explainer } from '@/components/shared/Explainer'
import { AttestButton } from '@/components/attest/AttestButton'
import { HonestWarningLines } from '@/components/items/HonestWarningLines'
import type { HonestWarnings } from '@/lib/honest-warnings'
import type { CheckRead as CheckReadData } from '@/lib/check-read'
import { CheckRead } from '@/components/check/CheckRead'
import { mapHref } from '@/lib/map-links'
import { runsOnReadable } from '@/lib/map-tools'

export function CheckResultCard({ encoded, footer, askSlug = null, lookedUp = true, usage, warnings, read }: {
  encoded: unknown
  /** Etap 14c — what we read about it (kind, declared category, atom); undefined = no block. */
  read?: CheckReadData
  /**
   * Etap 12 — the two honest warnings (lib/honest-warnings.ts). Each line only when true; null (a
   * failed read) or undefined (not read) draws nothing. Never part of the people, the seals or the chip.
   */
  warnings?: HonestWarnings | null
  footer?: React.ReactNode
  /**
   * Etap 13 — what agents report through ARP about this item (lib/arp-usage.ts): its own line under
   * the people, never part of them. null = it couldn't be read (the line says so, never 0);
   * undefined = no line (an agent's card, or an item with no atom yet).
   */
  usage?: ArpUsage | null
  /** Etap 9 — opened from a trust link (`?for=<slug>`): the dialog starts on that trust context. */
  askSlug?: string | null
  /** Etap 10b — false: an address of a kind we never look up (a website, an MCP server URL), with no atom yet. */
  lookedUp?: boolean
}) {
  const router = useRouter()
  const ask = contextBySlug(askSlug)
  const card = decodeFromCache<CheckCard>(encoded)
  const item = card.origin === 'item' ? card.item ?? null : null
  // Somebody on either side, or a wallet on both (Etap 11): the other side is never left out of "has anybody spoken".
  const spoken = (card.attesters?.length ?? 0) > 0 || (card.against?.length ?? 0) > 0 || (card.sides?.bothSides.length ?? 0) > 0
  // Nobody has said anything: an item whose people were read and are none (always so before its atom exists).
  const silent = !!item && card.attesters !== null && !spoken
  // What its registry says is read here, because its place depends on it: a warning stands right under the name.
  const registry = useRegistry(card.item?.address)
  const warned = hasWarnings(registry)
  return (
    <article
      className="rounded-2xl border border-[#C8963C]/25 bg-[#111318]/90 p-5 sm:p-6"
      data-testid="check-result"
      data-agent-id={card.id}
      data-origin={card.origin}
      data-atom={item ? String(item.atom) : undefined}
      data-against={card.against ? card.against.length : undefined}
      data-disputed={card.tier ? String(card.tier.disputed) : undefined}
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

      {registry && warned && <RegistrySays read={registry} className="mt-4" />}
      {read && <CheckRead read={read} name={card.name} />}
      {card.item && runsOnReadable(card.item.address) && (
        <Link href={mapHref(card.item.address)} className="mt-3 inline-flex min-h-[44px] items-center text-sm font-medium text-[#C8963C] hover:underline" data-testid="check-map-link">{CHECK_MAP_LINK}</Link>
      )}

      {(!item || item.atom) && (
        <div className="flex items-center gap-1.5 mt-4">
          <AgentTierChip tier={card.tier} loading={false} />
          <Explainer term="tiers" />
        </div>
      )}

      {/* Etap 17, run B: what its registry says, above the people. Facts of a registry, never people. A warning stands under the name instead. */}
      {registry && !warned && <RegistrySays read={registry} className="mt-4" />}

      {card.attesters && !silent && <SealRow attesters={card.attesters} size="lg" className="mt-4" />}

      {/* Etap 12f — People: the one block every surface draws (the agent page, the modal, this card). Both sides
          per trust context, each person by name with the side and the day; the line under the heading is the
          counts. An item nobody has spoken about says so here, with "not a yes and not a no". */}
      <PeopleBlock
        framed={false}
        className="mt-4"
        sides={card.attesters === null || card.against === null ? null : card.sides ?? { trust: [], against: [], bothSides: [] }}
        count={card.attesters === null || card.against === null ? null : { for: card.attesters.length, against: card.against.length }}
        nobodyNote={item ? <p className="mt-1 text-sm text-[#7A838D]" data-testid="people-nobody-note">{ITEM_NOBODY_NOTE}</p> : undefined}
      />

      {/* Etap 12 — two honest warnings, each only when true; a failed read shows no line. */}
      {spoken && <HonestWarningLines warnings={warnings?.warnings} showWhere className="mt-4" />}

      {silent && !SEED_BY_ATOM_ID.has(card.id.toLowerCase()) && (
        <p className="mt-3 text-sm text-[#B5BDC6]" data-testid="item-not-listed-yet">{ADD_NOT_LISTED_YET}</p>
      )}

      {item && !item.atom && !lookedUp && (
        <p className="mt-3 text-sm text-[#B5BDC6]" data-testid="item-not-looked-up">{ITEM_NOT_LOOKED_UP}</p>
      )}

      {item && usage !== undefined && (
        <p
          className="mt-4 text-sm text-[#B5BDC6]"
          data-testid="arp-report"
          data-state={usage === null ? 'unread' : usage.worked + usage.failed === 0 ? 'nothing' : 'some'}
          title={usage ? `${ARP_REPORT_NOTE} ${usage.readAt}` : ARP_REPORT_NOTE}
        >
          <span data-testid="arp-report-line">{arpReportSentence(usage)}</span>{' '}
          <a href={ARP_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white" data-testid="arp-link">
            {ARP_REPORT_SOURCE}
          </a>
          <span className="block mt-0.5 text-xs text-[#7A838D]">{ARP_REPORT_NOTE}</span>
        </p>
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
              both
              onDone={() => router.refresh()}
            />
          </>
        ) : (
          // An agent's card has both answers too (Etap 11): Trust, and Against.
          <AttestButton agentId={card.id} agentName={card.name} variant="hero" preselect={ask} label={ITEM_TRUST_CTA} both onDone={() => router.refresh()} />
        )}
      </div>

      {item && <p className="mt-4 text-xs text-[#7A838D]" data-testid="not-affiliated">{ITEM_NOT_AFFILIATED}</p>}
      {footer}
    </article>
  )
}
