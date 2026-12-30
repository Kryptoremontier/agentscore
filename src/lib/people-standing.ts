/**
 * The card's answer to "Can I use this?" (Etap 18): one main line and one small line, from what the
 * People block and the tier already know. Pure words over existing numbers: nothing is counted here
 * that `statementSides` and `calculateAgentTier` did not count, and no rule is decided here.
 *
 *   "1 person says it works."   "Counts from Jan 5. It takes 2 people for Established."
 *   "2 people say it works."    "1 counts from Jan 6. It takes 2 people for Established."
 *   "3 people say it works. 1 says it didn’t."
 *   "Disputed. 3 people say it works. 2 say it didn’t."   "2 of 5 people who count are against it."
 */

import type { SidePerson, StatementSides } from './agent-profile'
import type { AgentTierResult } from './agent-tier'
import type { Side } from './people-block'
import {
  ITEM_NOBODY, BOTH_SIDES_RULE, TIER_LABEL, PEOPLE_UNREAD_MAIN, PEOPLE_UNREAD_NOTE, againstOfCounted, belowFloorLine, bothSidesOnlyLine,
  COUNTS_FROM_ALONE, countLaterLine, countsFromGroups, dayOf, disputedFromLine, disputedMain, startUnreadLine, takesAmount, takesPeople,
  tierFromSentence, worksLine,
} from './people-copy'

export interface Standing {
  state: 'unread' | 'nobody' | 'some'
  main: string
  /** The small line under it, in sentences; '' = nothing to add. */
  small: string
}

/** One person of the short list: a wallet once, with what they said on each side and for what. */
export interface Spoke {
  wallet: string
  trust: string[]
  against: string[]
}

type StandingTier = Pick<AgentTierResult, 'tier' | 'attesters' | 'next' | 'pending' | 'disputed' | 'against' | 'disputedFrom'>

/** A wallet's standing on one side, over every trust context: it counts once it counts in one. */
type Waits = { counts: true } | { counts: false; from: number | null; belowFloor: boolean }

function onSide(sides: StatementSides, side: Side): Map<string, Waits> {
  const out = new Map<string, Waits>()
  const add = (p: SidePerson) => {
    const key = p.wallet.toLowerCase()
    const had = out.get(key)
    if (had?.counts) return
    if (p.counts) { out.set(key, { counts: true }); return }
    const from = p.countsFrom ?? null
    const best = had && had.from !== null && (from === null || had.from <= from) ? had.from : from
    out.set(key, { counts: false, from: best, belowFloor: p.belowFloor && (had?.belowFloor ?? true) })
  }
  for (const c of sides[side]) c.people.forEach(add)
  return out
}

/** When the people of one side who are not counted yet will be. */
function waitingLines(people: Map<string, Waits>, side: Side, bothSpoke: boolean): string[] {
  const waiting = [...people.values()].filter((p): p is Extract<Waits, { counts: false }> => !p.counts)
  const dated = waiting.filter((p) => !p.belowFloor && p.from !== null).map((p) => p.from as number).sort((a, b) => a - b)
  const lines: string[] = []
  if (dated.length > 0) {
    const groups: Array<{ n: number; day: string }> = []
    for (const ms of dated) {
      const day = dayOf(ms)
      const last = groups[groups.length - 1]
      if (last?.day === day) last.n++
      else groups.push({ n: 1, day })
    }
    lines.push(people.size === 1 && !bothSpoke ? COUNTS_FROM_ALONE(groups[0].day)
      : groups.length > 2 ? countLaterLine(dated.length, groups[0].day)
      : countsFromGroups(groups, side, bothSpoke))
  }
  const unknown = waiting.filter((p) => !p.belowFloor && p.from === null).length
  if (unknown > 0) lines.push(startUnreadLine(unknown))
  const small = waiting.filter((p) => p.belowFloor).length
  if (small > 0) lines.push(belowFloorLine(small))
  return lines
}

const inTTrust = (wei: bigint) => String(Number(wei) / 1e18)

/** Where it stands, and what the next rung takes. The rule's own answer, never a second one. */
function tierLines(tier: StandingTier): string[] {
  if (tier.disputed) return [`${againstOfCounted(tier.against, tier.attesters + tier.against)}.`]
  const lines: string[] = []
  if (tier.tier !== 'unverified') lines.push(`${TIER_LABEL[tier.tier]}.`)
  if (tier.pending) lines.push(tierFromSentence(TIER_LABEL[tier.pending.tier], dayOf(tier.pending.from)))
  else if (tier.next) {
    const label = TIER_LABEL[tier.next.tier]
    // Enough people and too little put in: "it takes 2 people" would be false.
    lines.push(tier.attesters >= tier.next.minAttesters ? takesAmount(inTTrust(tier.next.minAttestedWei), label) : takesPeople(tier.next.minAttesters, label))
  }
  if (tier.disputedFrom !== null) lines.push(`${disputedFromLine(tier.disputedFrom)}.`)
  return lines
}

/**
 * `sides` / `count` null = the read failed: said so, never "nobody". `tier` null = not known here (the
 * line then has only the people). `nobodyNote`: under "Nobody has said anything about this yet.".
 */
export function standingOf(
  sides: StatementSides | null, count: { for: number; against: number } | null, tier: StandingTier | null, nobodyNote = '',
): Standing {
  if (!sides || !count) return { state: 'unread', main: PEOPLE_UNREAD_MAIN, small: PEOPLE_UNREAD_NOTE }
  if (count.for + count.against === 0) {
    return sides.bothSides.length > 0
      ? { state: 'some', main: bothSidesOnlyLine(sides.bothSides.length), small: BOTH_SIDES_RULE }
      : { state: 'nobody', main: ITEM_NOBODY, small: nobodyNote }
  }
  const bothSpoke = count.for > 0 && count.against > 0
  const line = worksLine(count.for, count.against)
  const small = [
    ...waitingLines(onSide(sides, 'trust'), 'trust', bothSpoke),
    ...waitingLines(onSide(sides, 'against'), 'against', bothSpoke),
    // With only people against there is no rung to climb: the line says nothing about Established.
    ...(tier && (count.for > 0 || tier.disputed || tier.disputedFrom !== null) ? tierLines(count.for > 0 ? tier : { ...tier, next: null, pending: null }) : []),
  ].join(' ')
  return { state: 'some', main: tier?.disputed ? disputedMain(line) : line, small }
}

/** The short list: the connected wallet first, then who trusts it, then who is against it, each in the order they came. */
export function whoSpoke(sides: StatementSides, you: string | null = null): Spoke[] {
  const all = new Map<string, Spoke & { first: number }>()
  for (const side of ['trust', 'against'] as const) {
    for (const c of sides[side]) {
      for (const p of c.people) {
        const key = p.wallet.toLowerCase()
        const s = all.get(key) ?? { wallet: p.wallet, trust: [], against: [], first: Infinity }
        s[side].push(c.label)
        s.first = Math.min(s.first, p.since ?? Infinity)
        all.set(key, s)
      }
    }
  }
  const mine = you?.toLowerCase()
  const rank = (s: Spoke) => (s.wallet.toLowerCase() === mine ? 0 : s.trust.length > 0 ? 1 : 2)
  return [...all.values()].sort((a, b) => rank(a) - rank(b) || (a.first === b.first ? 0 : a.first - b.first)).map(({ wallet, trust, against }) => ({ wallet, trust, against }))
}
