'use client'

/**
 * The /check answer: one card. Etap 18, the first phone screen answers "Can I use this?":
 *
 *   a warning, when a registry has one (who warns, its own words, how many more)
 *   the people: "1 person says it works.", what counts and from when, each by name (PeopleBlock)
 *   rows, closed: what its registry says · what it runs on · reports from agents · every event so far ·
 *   built it? link and badge · something is wrong here
 *
 * Nothing the older card had is gone: it stands in a row, one tap deeper. On a phone the question and the
 * two answers are the bar at the bottom; on a desktop they are under the people. The server hands the card
 * over encoded (bigints) as /agents does with its list; every number is the /agents card's own derivation
 * (lib/check-agent.ts).
 *
 * An item named by its address (Etap 10b): its own name is the heading, the address is the line over the
 * card. Name and address only: no logo, no brand asset; the not-affiliated line is on every one. With no
 * atom yet the card says "Nobody has said anything about this yet": not a yes, not a no.
 *
 * Reports from agents (ARP, Etap 13) are a separate signal in a row of their own: never in the people line
 * or the tier.
 */

import { Breakable, nameSize } from '@/components/shared/Breakable'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAccount } from 'wagmi'
import { decodeFromCache } from '@/lib/json-codec'
import { updatedAgoLabel } from '@/lib/agents-page-types'
import type { CheckCard } from '@/lib/check-agent'
import {
  originLabel, builderAsk, checkReadReport, reportsRow, runsOnRow, CARD_ROW,
  ADD_NOT_LISTED_YET, ITEM_NOT_AFFILIATED, ITEM_NOBODY_NOTE, ITEM_NOT_LOOKED_UP,
  ARP_REPORT_SOURCE, ARP_REPORT_NOTE, arpReportSentence,
} from '@/lib/people-copy'
import { registryAnswer } from '@/lib/registry-facts'
import { ARP_URL, type ArpUsage } from '@/lib/arp-usage'
import { SEED_BY_ATOM_ID } from '@/lib/seed-items'
import { contextBySlug } from '@/lib/trust-contexts'
import { RegistrySays, RegistryWarns, hasWarnings, useRegistry, withVersionNamed } from '@/components/trust/RegistrySays'
import { PeopleBlock, PeopleRecord } from '@/components/trust/PeopleBlock'
import { CardRow, CardRowLink, CardRowReport, CardRows } from '@/components/trust/CardRow'
import { SayPair } from '@/components/profile/AgentPeople'
import { BackingScore } from '@/components/agents/BackingScore'
import { Explainer } from '@/components/shared/Explainer'
import { AttestStickyBar } from '@/components/attest/AttestStickyBar'
import type { HonestWarnings } from '@/lib/honest-warnings'
import type { CheckRead as CheckReadData } from '@/lib/check-read'
import { CheckRead } from '@/components/check/CheckRead'
import { BUILDER_ANCHOR } from '@/components/check/CheckShare'
import { mapHref } from '@/lib/map-links'
import { runsOnReadable, shortName } from '@/lib/map-tools'
import { clearSaid, noteSaid, saidLately, showOwnLine } from '@/lib/said-here'

/** How often the card is read again after the person's own statement, until their line is on it. */
const REREAD_MS = 4_000

export function CheckResultCard({ encoded, askSlug = null, lookedUp = true, usage, warnings, read, versionNamed = null, yourTrust, events, builder }: {
  encoded: unknown
  /** Etap 14c — what we read about it (kind, declared category, atom); undefined = no block. */
  read?: CheckReadData
  /** Etap 20 A — the version the person asked about; its registry was asked about the latest, and the row says so. */
  versionNamed?: string | null
  /**
   * Etap 12 — the two honest warnings (lib/honest-warnings.ts). Each line only when true; null (a
   * failed read) or undefined (not read) draws nothing. Never part of the people, the seals or the chip.
   */
  warnings?: HonestWarnings | null
  /**
   * Etap 13 — what agents report through ARP about this item (lib/arp-usage.ts): its own row, never
   * part of the people. null = it couldn't be read (the row says so, never 0); undefined = no row (an
   * agent's card, or an item with no atom yet).
   */
  usage?: ArpUsage | null
  /** Etap 9 — opened from a trust link (`?for=<slug>`): the dialog starts on that trust context. */
  askSlug?: string | null
  /** Etap 10b — false: an address of a kind we never look up (a website, an MCP server URL), with no atom yet. */
  lookedUp?: boolean
  /** The connected wallet's own trust and its Redeem: a row that is there only when it has any. */
  yourTrust?: React.ReactNode
  /** Every trust event, oldest first; null = there is none to show. */
  events?: React.ReactNode
  /** The trust link, the badge and the card's own link. */
  builder?: React.ReactNode
}) {
  const router = useRouter()
  const { address: wallet } = useAccount()
  const ask = contextBySlug(askSlug)
  const card = decodeFromCache<CheckCard>(encoded)
  const item = card.origin === 'item' ? card.item ?? null : null
  // Its own name, not its address: "graphql-request". The address is the line over the card, whole.
  const name = item ? shortName(item.address) : card.name
  // Somebody on either side, or a wallet on both (Etap 11): the other side is never left out of "has anybody spoken".
  const spoken = (card.attesters?.length ?? 0) > 0 || (card.against?.length ?? 0) > 0 || (card.sides?.bothSides.length ?? 0) > 0
  // Nobody has said anything: an item whose people were read and are none (always so before its atom exists).
  const silent = !!item && card.attesters !== null && !spoken
  const peopleRead = card.attesters !== null && card.against !== null
  const sides = card.sides ?? { trust: [], against: [], bothSides: [] }
  // What its registry says is read here, because a warning is the card's first line.
  const asked = useRegistry(card.item?.address)
  const registry = asked && versionNamed && card.item ? withVersionNamed([asked], [card.item.address], { [card.item.address]: versionNamed })[0] : asked
  const warned = hasWarnings(registry)

  // After the person's own signature the card is read again until their line is on it, and shows it.
  const you = wallet ?? null
  const mine = !!you && [...(card.attesters ?? []), ...(card.against ?? [])].some((p) => p.wallet.toLowerCase() === you.toLowerCase())
  useEffect(() => {
    if (!saidLately(card.id)) return
    if (mine) { if (showOwnLine()) clearSaid(); return }
    const t = setTimeout(() => router.refresh(), REREAD_MS)
    return () => clearTimeout(t)
    // `encoded` changes with every read of the card: each one that does not have the line yet asks for the next.
  }, [mine, encoded, card.id, router])
  const onDone = () => { noteSaid(card.id); router.refresh() }
  const subject = item ? { address: item.address, atomUri: item.atomUri } : null
  const reports = usage ? usage.worked + usage.failed : 0

  return (
    <article
      className="rounded-2xl border border-[#C8963C]/25 bg-[#111318]/90 p-4 sm:p-6"
      data-testid="check-result"
      data-agent-id={card.id}
      data-origin={card.origin}
      data-atom={item ? String(item.atom) : undefined}
      data-against={card.against ? card.against.length : undefined}
      data-disputed={card.tier ? String(card.tier.disputed) : undefined}
    >
      <h1 className={`${nameSize(name)} font-extrabold tracking-display leading-tight text-white [overflow-wrap:anywhere]`} data-testid="check-name"><Breakable text={name} /></h1>
      <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="check-origin" data-page-purpose>{originLabel(card.origin, item?.kind)}</p>
      {ask && <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="trust-ask" data-context={ask.slug}>{builderAsk(ask.label)}</p>}

      {registry && warned && <RegistryWarns read={registry} className="mt-4" />}

      <PeopleBlock
        framed={false}
        more={false}
        second={warned}
        className="mt-4"
        you={you}
        tier={card.tier}
        sides={peopleRead ? sides : null}
        count={peopleRead ? { for: card.attesters!.length, against: card.against!.length } : null}
        nobodyNote={ITEM_NOBODY_NOTE}
        actions={<SayPair agentId={card.id} agentName={name} item={subject} preselect={ask} onDone={onDone} />}
      />

      {silent && !SEED_BY_ATOM_ID.has(card.id.toLowerCase()) && (
        <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="item-not-listed-yet">{ADD_NOT_LISTED_YET}</p>
      )}
      {item && !item.atom && !lookedUp && (
        <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="item-not-looked-up">{ITEM_NOT_LOOKED_UP}</p>
      )}

      <CardRows className="mt-6">
        {yourTrust}
        <CardRow title={registry ? CARD_ROW.registry : CARD_ROW.read} answer={registry ? registryAnswer([registry]) : null} testId="row-registry">
          <div className="space-y-4">
            {registry && <RegistrySays read={registry} bare />}
            {read && <CheckRead read={read} />}
            {item && (
              // The thing itself, by its address: a plain link, opened by the person, never fetched by us.
              <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-block text-sm text-[#E8B84B] underline underline-offset-2 [overflow-wrap:anywhere]" data-testid="item-link">{new URL(item.url).hostname}</a>
            )}
            {/* The backing score of an agent (Etap 9): one number on the card, the people; this one only here. */}
            {!item && (
              <p className="inline-flex items-center gap-1.5 text-sm text-[#7A838D]" data-testid="check-details"><BackingScore value={card.backing} tip={card.backingTip} /><Explainer term="backing" /></p>
            )}
          </div>
        </CardRow>
        {card.item && runsOnReadable(card.item.address) && <CardRowLink title={runsOnRow(registry?.status === 'read' ? registry.block.runsOn ?? null : null)} href={mapHref(card.item.address)} testId="check-map-link" />}
        {item && usage !== undefined && (
          <CardRow title={reportsRow(usage)} testId="row-reports">
            <p
              className="text-sm text-[#B5BDC6]"
              data-testid="arp-report"
              data-state={usage === null ? 'unread' : reports === 0 ? 'nothing' : 'some'}
              title={usage ? `${ARP_REPORT_NOTE} ${usage.readAt}` : ARP_REPORT_NOTE}
            >
              <span data-testid="arp-report-line">{arpReportSentence(usage)}</span>{' '}
              <a href={ARP_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white" data-testid="arp-link">
                {ARP_REPORT_SOURCE}
              </a>
              <span className="mt-1 block text-[#7A838D]">{ARP_REPORT_NOTE}</span>
            </p>
          </CardRow>
        )}
        {(spoken || events) && (
          <CardRow title={CARD_ROW.events} testId="row-events">
            <div className="space-y-6">
              {peopleRead && spoken && <PeopleRecord sides={sides} tier={card.tier} attesters={card.attesters} warnings={warnings?.warnings} />}
              {events}
            </div>
          </CardRow>
        )}
        {builder && <CardRow title={CARD_ROW.builder} testId="row-builder" id={BUILDER_ANCHOR}>{builder}</CardRow>}
        <CardRowReport title={CARD_ROW.wrong} message={checkReadReport(card.name)} testId="check-read-wrong" />
      </CardRows>

      <p className="mt-4 text-sm text-[#7A838D]">
        {item && <span data-testid="not-affiliated">{ITEM_NOT_AFFILIATED} </span>}
        <span data-testid="check-age" title={card.dataReadAt}>{updatedAgoLabel(card.dataAgeSeconds)}.</span>
      </p>
      <AttestStickyBar agentId={card.id} agentName={name} item={subject} preselect={ask} onDone={onDone} />
    </article>
  )
}
