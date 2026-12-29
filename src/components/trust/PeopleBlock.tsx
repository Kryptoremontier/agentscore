'use client'

/**
 * People (Etap 12f): the one way every surface shows who has spoken — the agent page, the /agents
 * modal, /check and an item's card. It replaced the green "Who trusts it, and for what" section
 * (Etaps 3–5) and the /check card's "Who said what" list (Etap 11), which drew the same facts two ways.
 *
 *   People                                          [Trust] [Against]   ← desktop, agent surfaces
 *   1 person trusts it · no one is against it
 *   (icon) Knowledge / Productivity                            1 person
 *     kryptoremontier.eth · Trust · 1st · since Jul 11, 2026
 *     0.0307 tTRUST put in (?)
 *
 * One group per trust context, both sides in it (lib/people-block.ts), each person by name with the
 * side, the place and the day, "counts from" while they do not count yet, the dust-floor note under
 * 0.01 tTRUST (Etaps 10a and 11, word for word). Up to PEOPLE_SHOWN names, then "Show all N". The
 * amount is one small muted line per context with a "?" that says it never counts. The wallets on
 * both sides of a statement are named last, with the rule (Etap 11).
 *
 * The card is the neutral dark glass with the amber hairline; the only colours are the two sides'
 * words (green Trust, red Against) and the amber icons. No emoji: the trust contexts' line icons.
 */

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { StatementSides } from '@/lib/agent-profile'
import { peopleGroups, shownPeople, PEOPLE_SHOWN, SIDE_COLOR, type PeopleGroup, type PeopleGroupPerson } from '@/lib/people-block'
import {
  PEOPLE_HEADING, WHO_VOUCHES_UNREAD, SIDE_LABEL, people, sinceLine, countsFromLine, BELOW_FLOOR,
  BOTH_SIDES_HEADING, BOTH_SIDES_RULE, bothSidesFor, notCountedYet, peopleBlockLine, putInLine, showAllPeople, SHOW_FEWER_PEOPLE,
} from '@/lib/people-copy'
import { PersonName } from '@/components/shared/PersonName'
import { ContextIcon } from '@/components/trust/ContextIcon'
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
  /** Next to the heading: the Trust / Against pair on a desktop agent surface. */
  actions?: ReactNode
  /** Under the line, when nobody has spoken (an item's "That is not a yes and not a no."). */
  nobodyNote?: ReactNode
  /** false: drawn inside another card (/check) — a hairline above instead of a card of its own. */
  framed?: boolean
  className?: string
}

export function PeopleBlock({ sides, count, actions, nobodyNote, framed = true, className = '' }: PeopleBlockProps) {
  const frame = framed
    ? 'rounded-2xl border border-[#C8963C]/20 bg-[#111318]/90 p-4 sm:p-5'
    : 'border-t border-white/[0.08] pt-4'
  const state = sides === undefined || count === undefined ? 'loading' : sides === null || count === null ? 'unread'
    : count.for + count.against + sides.bothSides.length === 0 ? 'nobody' : 'some'
  const heading = (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <h2 className="text-base font-semibold text-white" data-testid="people-heading">{PEOPLE_HEADING}</h2>
      {actions}
    </div>
  )

  return (
    <section className={`${frame} ${className}`} data-testid="people-block" data-state={state} aria-label={PEOPLE_HEADING}>
      {heading}
      {state === 'loading' ? (
        <div aria-busy className="mt-3 space-y-2 animate-pulse">
          <div className="h-4 w-56 max-w-full rounded bg-white/10" />
          <div className="h-12 rounded-xl bg-white/[0.04]" />
        </div>
      ) : state === 'unread' ? (
        <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="people-line">{WHO_VOUCHES_UNREAD}</p>
      ) : (
        <>
          <p className="mt-1.5 text-sm sm:text-base text-[#B5BDC6]" data-testid="people-line">
            {peopleBlockLine(count!.for, count!.against, sides!.bothSides.length)}
          </p>
          {state === 'nobody' && nobodyNote}
          {state === 'some' && <Groups sides={sides!} />}
        </>
      )}
    </section>
  )
}

function Groups({ sides }: { sides: StatementSides }) {
  const groups = peopleGroups(sides)
  // Etap 14h: the "First 100" marks arrive after the block is drawn; none is drawn until then.
  const first = useFirstHundred()
  return (
    <div className="mt-4 space-y-4">
      {groups.map((g) => <Group key={g.termId} group={g} first={first} />)}
      {sides.bothSides.length > 0 && (
        <div data-testid="both-sides" aria-label={BOTH_SIDES_HEADING}>
          <h3 className="text-sm font-medium text-white">{BOTH_SIDES_HEADING}</h3>
          <ul className="mt-1.5 space-y-1">
            {sides.bothSides.map((b) => (
              <li key={b.wallet.toLowerCase()} className="text-sm text-[#B5BDC6] break-words" data-testid="both-sides-person">
                <Link href={`/profile/${b.wallet}`} className="font-mono text-[#C8963C] hover:underline"><PersonName wallet={b.wallet} /></Link>
                {': '}{bothSidesFor(b.domains)}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-[#7A838D]" data-testid="both-sides-rule">{BOTH_SIDES_RULE}</p>
        </div>
      )}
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
    <div className="rounded-xl border border-white/[0.06] bg-[#0F1113]/70 px-3.5 py-3" data-testid="people-group" data-context={group.label}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="flex items-start gap-2 min-w-0 text-sm font-semibold text-white">
          <ContextIcon label={group.label} className="w-4 h-4 mt-0.5 flex-shrink-0 text-accent" />
          <span className="break-words" data-testid="people-context">{group.label}</span>
        </h3>
        <span className="flex-shrink-0 text-right text-xs text-[#B5BDC6] pt-0.5" data-testid="people-group-count">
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
          className="mt-2 text-xs font-medium text-accent hover:underline"
          aria-expanded={open}
          data-testid="people-show-all"
        >
          {open ? SHOW_FEWER_PEOPLE : showAllPeople(group.people.length)}
        </button>
      )}
      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#7A838D]" data-testid="people-amount">
        <span>{putInLine(onTrust ? tTrust(trust) : null, onAgainst ? tTrust(against) : null)}</span>
        <Explainer term="amount" />
      </p>
    </div>
  )
}

function Person({ person: p, first }: { person: PeopleGroupPerson; first: FirstHundredState }) {
  return (
    <li className="text-sm leading-6 text-[#B5BDC6] break-words" data-testid="side-person" data-side={p.side} data-counts={String(p.counts)}>
      <Link href={`/profile/${p.wallet}`} className="font-mono text-[#C8963C] hover:underline">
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
