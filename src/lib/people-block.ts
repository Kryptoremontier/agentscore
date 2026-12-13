/**
 * The People block (Etap 12f) as data: what components/trust/PeopleBlock.tsx draws on every surface
 * that lists people (the agent page, the /agents modal, /check and an item's card). Pure.
 *
 * One group per trust context, both sides in it: the people who trust it for that context (Trust),
 * then the people against it there (Against), each earliest first — the order and the fields of
 * `statementSides` (lib/agent-profile.ts), which this only regroups. Nothing is counted here that the
 * reader did not count: a person is listed exactly as `statementSides` lists them.
 *
 * The amount is one line per group, what the people on each side put in and have not taken out
 * (the sum of their `putInWei`). It is shown, small; it never orders, filters or counts anybody.
 */

import type { SideContext, SidePerson, StatementSides } from './agent-profile'

/** The two sides' words on screen: the palette's green and red (every Trust / Against, the dialog's side picker too). */
export const SIDE_COLOR = { trust: '#2ECC71', against: '#EF6B6B' } as const

/** Names shown per trust context before "Show all N". */
export const PEOPLE_SHOWN = 5

export type Side = 'trust' | 'against'

export interface PeopleGroupPerson extends SidePerson {
  side: Side
}

export interface PeopleGroup {
  termId: string
  label: string
  /** Trust first, then Against; each side earliest first (statementSides' order). */
  people: PeopleGroupPerson[]
  /** tTRUST put in and not taken out, per side, wei. 0n on a side with nobody. */
  putInWei: { trust: bigint; against: bigint }
}

const sum = (people: readonly SidePerson[]) => people.reduce((acc, p) => acc + p.putInWei, 0n)

/**
 * Both sides of `sides`, one group per trust context: contexts somebody trusts it for come first, in
 * the reader's order, then contexts with people only against it.
 */
export function peopleGroups(sides: StatementSides): PeopleGroup[] {
  const groups = new Map<string, PeopleGroup>()
  const add = (side: Side, contexts: readonly SideContext[]) => {
    for (const c of contexts) {
      const g = groups.get(c.termId) ?? { termId: c.termId, label: c.label, people: [], putInWei: { trust: 0n, against: 0n } }
      g.people.push(...c.people.map((p) => ({ ...p, side })))
      g.putInWei[side] += sum(c.people)
      groups.set(c.termId, g)
    }
  }
  add('trust', sides.trust)
  add('against', sides.against)
  return [...groups.values()]
}

/** Distinct wallets listed on one side, over every trust context (the people line's count when the caller has no summary). */
export function peopleOnSide(sides: StatementSides, side: Side): number {
  return new Set(sides[side].flatMap((c) => c.people.map((p) => p.wallet.toLowerCase()))).size
}

/** "Show all": the first PEOPLE_SHOWN unless opened; how many more there are. */
export function shownPeople<T>(people: readonly T[], open: boolean): { shown: T[]; hidden: number } {
  if (open || people.length <= PEOPLE_SHOWN) return { shown: [...people], hidden: 0 }
  return { shown: people.slice(0, PEOPLE_SHOWN), hidden: people.length - PEOPLE_SHOWN }
}
