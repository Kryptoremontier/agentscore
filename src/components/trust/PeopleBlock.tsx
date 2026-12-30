'use client'

/**
 * People: the one way every surface shows who has spoken (Etap 12f; Etap 18, the answer first). The
 * agent page, the /agents modal, /check and an item's card, the map's panel.
 *
 *   1 person says it works.                                     the main line, 22 px
 *   Counts from Jan 5. It takes 2 people for Established. (?)   14 px
 *   kryptoremontier.eth
 *   Trust · AI / Coding
 *
 * Each person once, by name, with the side and for what; the connected wallet first, marked "You"
 * (lib/people-standing.ts). The full record (`PeopleRecord`: one group per trust context, the place and
 * the day, "counts from", the "First 100" mark, the small line of what was put in, the tier and its
 * seats) stands one tap deeper, in a row: nothing of it is gone, and the list is never drawn a second way.
 *
 * The only colours are the two sides' words (green Trust, red Against) and the amber icons.
 */

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { AttesterSummary, StatementSides } from '@/lib/agent-profile'
import type { AgentTierResult } from '@/lib/agent-tier'
import type { HonestWarning } from '@/lib/honest-warnings'
import { standingOf, whoSpoke, type Spoke } from '@/lib/people-standing'
import { peopleGroups, shownPeople, PEOPLE_SHOWN, SIDE_COLOR, type PeopleGroup, type PeopleGroupPerson } from '@/lib/people-block'
import {
  PEOPLE_HEADING, SIDE_LABEL, YOU_MARK, CARD_ROW, people, sinceLine, countsFromLine, BELOW_FLOOR,
  BOTH_SIDES_HEADING, BOTH_SIDES_RULE, bothSidesFor, notCountedYet, putInLine, showAllPeople, SHOW_FEWER_PEOPLE,
} from '@/lib/people-copy'
import { PersonName } from '@/components/shared/PersonName'
import { ContextIcon } from '@/components/trust/ContextIcon'
import { CardRow, CardRows } from '@/components/trust/CardRow'
import { AgentTierChip } from '@/components/agents/AgentTierChip'
import { SealRow } from '@/components/agents/SealRow'
import { HonestWarningLines } from '@/components/items/HonestWarningLines'
import { Explainer } from '@/components/shared/Explainer'
import { FirstMark } from '@/components/people/FirstMark'
import { BuilderMark } from '@/components/people/BuilderMark'
import { useFirstHundred, type FirstHundredState } from '@/lib/use-first-100'


const tTrust = (wei: bigint) => (Number(wei) / 1e18).toFixed(4)

export interface PeopleBlockProps {
  /** statementSides(entries): undefined = not read yet, null = the read failed (said as such, never "nobody"). */
  sides: StatementSides | null | undefined
  /** Everyone live on each side (summarizeAttesters / summarizeAgainst lengths): the line's counts. */
  count: { for: number; against: number } | null | undefined
  /** The tier's own answer: what the small line says about the next rung. null / absent = the line has only the people. */
  tier?: AgentTierResult | null
  /** The connected wallet: its own line is marked "You" and stands first. */
  you?: string | null
  /** Under the people: the question and the Trust / Against pair on a desktop. */
  actions?: ReactNode
  /** Under the main line, when nobody has spoken (an item's "That is not a yes and not a no."). */
  nobodyNote?: string
  /** A warning is the card's main line: this one steps down to 16. */
  second?: boolean
  /** The full record (places, days, amounts) stands in a row of its own under the list; false: the card has it elsewhere. */
  more?: boolean
  /** false: drawn inside another card. */
  framed?: boolean
  className?: string
}

export function PeopleBlock({ sides, count, tier = null, you = null, actions, nobodyNote, second = false, more = true, framed = true, className = '' }: PeopleBlockProps) {
  const frame = framed ? 'rounded-2xl border border-[#C8963C]/20 bg-[#111318]/90 p-4 sm:p-6' : ''
  const loading = sides === undefined || count === undefined
  const standing = loading ? null : standingOf(sides, count, tier, nobodyNote)

  return (
    <section className={`${frame} ${className}`} data-testid="people-block" data-state={standing?.state ?? 'loading'} aria-label={PEOPLE_HEADING}>
      {!standing ? (
        <div aria-busy className="space-y-2 animate-pulse">
          <div className="h-7 w-64 max-w-full rounded bg-white/10" />
          <div className="h-12 rounded bg-white/[0.04]" />
        </div>
      ) : (
        <>
          <h2 className={`${second ? 'text-base font-semibold' : 'text-[22px] leading-7 font-bold'} text-white`} data-testid="people-line">{standing.main}</h2>
          {standing.small && (
            <p className="mt-1 text-sm text-[#B5BDC6]" data-testid={standing.state === 'nobody' ? 'people-nobody-note' : 'people-standing'}>
              {standing.small}
              {standing.state === 'some' && <Explainer term="tiers" className="ml-1.5" />}
            </p>
          )}
          {standing.state === 'some' && <WhoSpoke sides={sides!} you={you} />}
        </>
      )}
      {actions}
      {more && standing?.state === 'some' && (
        <CardRows className="mt-3">
          <CardRow title={CARD_ROW.when} testId="people-more"><PeopleRecord sides={sides!} tier={tier} /></CardRow>
        </CardRows>
      )}
    </section>
  )
}

/** The short list: each person once, by name, with what they said and for what. */
function WhoSpoke({ sides, you }: { sides: StatementSides; you: string | null }) {
  const [open, setOpen] = useState(false)
  const everyone = whoSpoke(sides, you)
  const { shown } = shownPeople(everyone, open)
  return (
    <div className="mt-3" data-testid="who-spoke">
      <ul className="space-y-2">
        {shown.map((p) => <SpokeRow key={p.wallet.toLowerCase()} person={p} you={p.wallet.toLowerCase() === you?.toLowerCase()} />)}
        {sides.bothSides.map((b) => (
          <li key={`both:${b.wallet.toLowerCase()}`} className="break-words text-sm text-[#B5BDC6]" data-testid="who-both-sides">
            <Link href={`/profile/${b.wallet}`} className="text-base text-[#E8B84B] hover:underline"><PersonName wallet={b.wallet} /></Link>
            {b.wallet.toLowerCase() === you?.toLowerCase() && <You />}
            <span className="block">{bothSidesFor(b.domains)}</span>
          </li>
        ))}
      </ul>
      {everyone.length > PEOPLE_SHOWN && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 min-h-[44px] text-sm font-medium text-accent hover:underline" aria-expanded={open} data-testid="who-show-all">
          {open ? SHOW_FEWER_PEOPLE : showAllPeople(everyone.length)}
        </button>
      )}
    </div>
  )
}

const You = () => <span className="ml-2 inline-block rounded-full border border-white/25 px-2 text-sm leading-5 text-white" data-testid="you-mark">{YOU_MARK}</span>

function SpokeRow({ person: p, you }: { person: Spoke; you: boolean }) {
  return (
    <li className="break-words" data-testid="who-person" data-you={you || undefined} data-wallet={p.wallet.toLowerCase()}>
      <Link href={`/profile/${p.wallet}`} className="text-base text-[#E8B84B] hover:underline"><PersonName wallet={p.wallet} /></Link>
      {you && <You />}
      <BuilderMark wallet={p.wallet} className="ml-2" />
      {(['trust', 'against'] as const).filter((side) => p[side].length > 0).map((side) => (
        <span key={side} className="block text-sm text-[#B5BDC6]">
          <span className="font-medium" style={{ color: SIDE_COLOR[side] }} data-side-word>{SIDE_LABEL[side]}</span>
          {' · '}{p[side].join(', ')}
        </span>
      ))}
    </li>
  )
}

/**
 * The full record behind the short list: per trust context each person with their place, the day, when they
 * count, their "First 100" mark, and the small line of what was put in. Then the tier and its three seats.
 */
export function PeopleRecord({ sides, tier = null, attesters, warnings }: {
  sides: StatementSides
  tier?: AgentTierResult | null
  /** Who trusts it, for the three seats; absent = no seats drawn. */
  attesters?: readonly AttesterSummary[] | null
  /** The two honest warnings about the money, each only when true. */
  warnings?: readonly HonestWarning[] | null
}) {
  const groups = peopleGroups(sides)
  // Etap 14h: the "First 100" marks arrive after the block is drawn; none is drawn until then.
  const first = useFirstHundred()
  return (
    <div className="space-y-6" data-testid="people-record">
      {groups.map((g) => <Group key={g.termId} group={g} first={first} />)}
      {sides.bothSides.length > 0 && (
        <div data-testid="both-sides" aria-label={BOTH_SIDES_HEADING}>
          <h3 className="text-base font-semibold text-white">{BOTH_SIDES_HEADING}</h3>
          <ul className="mt-1 space-y-1">
            {sides.bothSides.map((b) => (
              <li key={b.wallet.toLowerCase()} className="text-sm text-[#B5BDC6] break-words" data-testid="both-sides-person">
                <Link href={`/profile/${b.wallet}`} className="text-[#E8B84B] hover:underline"><PersonName wallet={b.wallet} /></Link>
                {': '}{bothSidesFor(b.domains)}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-[#7A838D]" data-testid="both-sides-rule">{BOTH_SIDES_RULE}</p>
        </div>
      )}
      {tier && (
        <div>
          <span className="flex flex-wrap items-center gap-1.5"><AgentTierChip tier={tier} loading={false} /><Explainer term="tiers" /></span>
          {attesters && attesters.length > 0 && <SealRow attesters={[...attesters]} size="lg" className="mt-3" />}
        </div>
      )}
      <HonestWarningLines warnings={warnings} showWhere />
    </div>
  )
}

function Group({ group, first }: { group: PeopleGroup; first: FirstHundredState }) {
  const [open, setOpen] = useState(false)
  const { shown } = shownPeople(group.people, open)
  const { trust, against } = group.putInWei
  // Here and past the dust floor, not counted yet (Etap 10a): said in the header, and "counts from" by each name.
  const waiting = group.people.filter((p) => p.countsFrom !== undefined).length
  // A side's amount is printed when somebody is on that side.
  const onTrust = group.people.some((p) => p.side === 'trust')
  const onAgainst = group.people.some((p) => p.side === 'against')
  return (
    <div data-testid="people-group" data-context={group.label}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="flex items-start gap-2 min-w-0 text-base font-semibold text-white">
          <ContextIcon label={group.label} className="w-4 h-4 mt-1 flex-shrink-0 text-accent" />
          <span className="break-words" data-testid="people-context">{group.label}</span>
        </h3>
        <span className="flex-shrink-0 text-right text-sm text-[#B5BDC6]" data-testid="people-group-count">
          {people(group.people.length)}
          {waiting > 0 && <span className="block text-[#7A838D]" data-testid="row-not-counted">{notCountedYet(waiting)}</span>}
        </span>
      </div>
      <ul className="mt-2 space-y-1.5">
        {shown.map((p) => <Person key={`${p.side}:${p.wallet.toLowerCase()}`} person={p} first={first} />)}
      </ul>
      {group.people.length > PEOPLE_SHOWN && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-1 min-h-[44px] text-sm font-medium text-accent hover:underline"
          aria-expanded={open}
          data-testid="people-show-all"
        >
          {open ? SHOW_FEWER_PEOPLE : showAllPeople(group.people.length)}
        </button>
      )}
      <p className="mt-2 flex items-center gap-1.5 text-sm text-[#7A838D]" data-testid="people-amount">
        <span>{putInLine(onTrust ? tTrust(trust) : null, onAgainst ? tTrust(against) : null)}</span>
        <Explainer term="amount" />
      </p>
    </div>
  )
}

function Person({ person: p, first }: { person: PeopleGroupPerson; first: FirstHundredState }) {
  return (
    <li className="text-sm leading-6 text-[#B5BDC6] break-words" data-testid="side-person" data-side={p.side} data-counts={String(p.counts)}>
      <Link href={`/profile/${p.wallet}`} className="text-[#E8B84B] hover:underline">
        <PersonName wallet={p.wallet} />
      </Link>
      <FirstMark wallet={p.wallet} first={first} className="ml-1.5" />
      <BuilderMark wallet={p.wallet} className="ml-1.5" />
      {' · '}
      <span className="font-medium" style={{ color: SIDE_COLOR[p.side] }} data-testid="side-label" data-side-word>{SIDE_LABEL[p.side]}</span>
      {' · '}
      <span data-testid="side-since">{sinceLine(p.place, p.since)}</span>
      {p.countsFrom !== undefined && <>{' · '}<span className="text-[#7A838D]" data-testid="counts-from">{countsFromLine(p.countsFrom)}</span></>}
      {p.belowFloor && <>{' · '}<span className="text-[#7A838D]" data-testid="below-floor">{BELOW_FLOOR}</span></>}
    </li>
  )
}
