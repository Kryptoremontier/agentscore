/**
 * The config check (Etap 17, run B): "Check your agent's config before you turn it on."
 *
 * A person pastes the config their agent already has; the browser reads it and lists the addresses
 * found, each with a tick (components/map/MapPaste.tsx, run A). The ticked ones are looked up, and the
 * answer is one list, worst first: for each server what its registry warns about, then who has spoken
 * about it, then "Nobody has said anything about this yet." The map draws the same answer as a picture.
 *
 * Pure: the rows, their order and every word of the list. The order is an order of a list on a
 * screen. It is read by no count, no tier and no decision, and a registry's fact is never a person.
 */

import type { MapTool } from './map-tools'
import { NO_WARNING_LINE, WARNING_WEIGHT, noWarningsLine, otherVersionLine, type FactWarning, type FactsStatus, type RegistryFacts } from './registry-facts'

/** At most this many addresses in one check: the gate's batch takes as many (lib/gate-answer.ts; a test holds them equal). */
export const CONFIG_CHECK_MAX = 20

export interface ConfigRow {
  /**
   * The address whose registry was asked. The tool's own, or the page of the package the config names
   * when that package belongs to a listed tool: people speak about the tool, a registry about the package.
   */
  asked: string
  /** The tool as the map knows it: its address, its kind, who has spoken about it. */
  tool: MapTool
  facts: RegistryFacts
  /** Worst first. */
  warnings: FactWarning[]
}

export const hasWarning = (row: Pick<ConfigRow, 'warnings'>): boolean => row.warnings.length > 0
/** A registry was asked and did not answer, or only some of its sources did: that is never "no warnings". */
export const isUnread = (status: FactsStatus): boolean => status === 'unread' || status === 'partial'

/**
 * Where a row stands, worst first:
 *   0  a registry warns about it, the heaviest warning first (a security placeholder before all);
 *   1  people are against it, most first;
 *   2  its registry could not be read, the config asks for a version the latest does not satisfy, or who has spoken
 *      could not be read; the entries that were not read in full stand before these (`notReadAt`);
 *   3  nobody has said anything about it;
 *   4  people trust it, fewest first.
 * Equals keep the order they were found in.
 */
function placeOf(row: ConfigRow): [number, number] {
  const worst = row.warnings.reduce((max, w) => Math.max(max, WARNING_WEIGHT[w.kind]), 0)
  if (worst > 0) return [0, -worst]
  const people = row.tool.people
  if (people && people.against > 0) return [1, -people.against]
  if (!people || isUnread(row.facts.status) || otherVersionLine(row.facts)) return [2, 0]
  if (people.for === 0) return [3, 0]
  return [4, people.for]
}

export function worstFirst<T extends ConfigRow>(rows: readonly T[]): T[] {
  return rows.map((row, i) => ({ row, i, p: placeOf(row) })).sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1] || a.i - b.i).map((x) => x.row)
}

/** Where the entries that could not be read in full stand in the list (Etap 20 A2): under what is known to be wrong, above everything else. */
export const notReadAt = (rows: readonly ConfigRow[]): number => {
  const at = rows.findIndex((row) => placeOf(row)[0] > 1)
  return at < 0 ? rows.length : at
}

/** Of the rows, how many were checked: a registry answered in full, about the version the config asks for; or it warns. */
export const checkedOf = (rows: readonly ConfigRow[]): number =>
  rows.filter((row) => hasWarning(row) || (row.facts.status === 'read' && !otherVersionLine(row.facts))).length

/**
 * The numbers the list says: how many were checked, how many of them warn, and everything of the text that was not checked:
 * rows with no full answer, entries not read, servers of the person's own computer or from a URL, packages left out, and
 * the addresses unticked.
 */
export function countsOf(rows: readonly ConfigRow[], rest: { unread: readonly string[]; own: number; web: number; beside: number; left: number }) {
  const checked = checkedOf(rows)
  return { checked, warned: rows.filter(hasWarning).length, notChecked: rows.length - checked + rest.unread.length + rest.own + rest.web + rest.beside + rest.left }
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** Every word of the door and of the list. */
export const CONFIG_CHECK = {
  heading: 'Check your agent’s config before you turn it on.',
  what: 'Paste .mcp.json, claude_desktop_config.json or Cursor’s mcp.json. You get one list, worst first.',
  look: 'Check these',
  unread: 'Couldn’t check them right now. Nothing else was sent. Try again in a minute.',
  /** Under the home page's door: the same box on its own page, beside the one-address check. */
  onCheck: 'Or check one address',
  listHeading: 'Your config, worst first',
  /**
   * "3 of 10 have a warning." Never "the rest are fine": the line under the list says what no warning means. "No registry
   * warns about any of them" only when nothing of the config was left unchecked (Etap 20 A2); else the two numbers.
   */
  summary: (checked: number, warned: number, notChecked: number) => {
    const rest = notChecked > 0 ? ` ${notChecked} not checked.` : ''
    if (warned === 0) return notChecked > 0 ? `${checked} checked${checked > 0 ? ', no warnings' : ''}.${rest}` : `${n(checked, 'address', 'addresses')} checked. No registry warns about ${checked === 1 ? 'it' : 'any of them'}.`
    return `${n(checked, 'address', 'addresses')} checked. ${warned === checked ? (checked === 1 ? 'Its registry warns about it' : 'A registry warns about every one') : `${warned} of them ${warned === 1 ? 'has' : 'have'} a warning`}.${rest}`
  },
  unreadSome: (count: number) => `${n(count, 'registry answer', 'registry answers')} could not be read. That is not “no warnings”.`,
  left: (count: number) => `${count === 1 ? '1 address you unticked was' : `${count} addresses you unticked were`} not sent, and ${count === 1 ? 'is' : 'are'} not in the list.`,
  noWarning: NO_WARNING_LINE,
  rowUnread: 'Couldn’t read what its registry says right now.',
  rowNone: 'No registry to ask about this address.',
  /** "No warnings for its latest version (1.32.3) from npm, GitHub and OSV. Your config asks for 1.0.1. That version was not checked." */
  rowNoWarning: (facts: RegistryFacts) => noWarningsLine(facts) ?? 'No registry warning.',
  /** Said beside a warning too: the warning is about the latest version. null = the config names none, or the latest. */
  rowVersion: (facts: RegistryFacts) => otherVersionLine(facts, 'Your config'),
  /** A server installed from a file on the web. */
  web: (count: number) => `${n(count, 'server comes', 'servers come')} from a URL, so no registry stands behind ${count === 1 ? 'it and it was' : 'them and they were'} not checked.`,
  peopleUnread: 'Couldn’t read who has spoken about it.',
  /** It opens beside the list, so the list stays (Etap 20 A): nothing of a check is kept anywhere. */
  card: 'Its card (new tab)',
  /** A package of a listed tool: who has spoken is about the tool, and the row says so. */
  partOf: (tool: string) => `Part of ${tool}. People speak about that address:`,
  again: 'Check another config',
  map: 'See what a repo runs on, as a map',
} as const
